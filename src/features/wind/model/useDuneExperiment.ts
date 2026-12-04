import { useEffect, useMemo, useRef, useState } from "react";
import type {
  Brush,
  DuneExperiment,
  DuneFrame,
  DuneState,
  RidgeRegion,
  StepBudget,
  ViewLayer,
  WindConfig,
} from "../../../shared/types";
import { cloneState, createMass, massTotal } from "../../../shared/mass";
import { flatTerrain, gapTerrain } from "../model/terrain";
import { sculpt } from "../model/sculpt";
import {
  conservationResidual,
  crestLine,
  fromFrame,
  regionMask,
  stepDune,
  toFrame,
  tracerError,
} from "../model/engine";

const MAX_FRAMES = 300;

function stockInRegion(state: DuneState, next: RidgeRegion): number {
  const mask = regionMask(state.size, next);
  let stock = 0;
  for (let i = 0; i < mask.length; i++) {
    if (mask[i]) stock += state.sand.total[i] + state.air.total[i];
  }
  return stock;
}
const EMPTY_BUDGET: StepBudget = {
  step: 0,
  entrained: 0,
  deposited: 0,
  avalanched: 0,
  inflow: 0,
  outflow: 0,
  regionNet: 0,
};

export function useDuneExperiment(size = 64) {
  const [initial, setInitial] = useState<DuneState>(() => gapTerrain(size));
  const [frames, setFrames] = useState<DuneFrame[]>(() => [toFrame(gapTerrain(size))]);
  const [budgets, setBudgets] = useState<StepBudget[]>([]);
  const [cursor, setCursor] = useState(0);
  const [running, setRunning] = useState(false);
  const [region, setRegion] = useState<RidgeRegion | undefined>({
    x0: Math.floor(size * 0.2),
    y0: Math.floor(size * 0.25),
    x1: Math.floor(size * 0.75),
    y1: Math.floor(size * 0.75),
  });
  const [regionStartSand, setRegionStartSand] = useState(0);
  const [saved, setSaved] = useState<DuneExperiment | undefined>(undefined);
  const [showCompare, setShowCompare] = useState(false);
  const current = useRef<DuneState>(fromFrame(frames[0], initial.config));

  const initialSand = useMemo(() => massTotal(initial.sand), [initial]);

  // 当前展示状态：回放游标处的帧还原为完整状态。
  const state = useMemo(
    () => fromFrame(frames[Math.min(cursor, frames.length - 1)], initial.config),
    [frames, cursor, initial.config],
  );
  current.current = state;

  const crest = useMemo(() => (region ? crestLine(state, region) : []), [state, region]);
  const latest = budgets[cursor - 1] ?? EMPTY_BUDGET;
  const residual = conservationResidual(state, initialSand);
  const labelError = tracerError(state.sand) + tracerError(state.air);

  // 回到第 0 步（含切换预设、塑形、重置）或更换区域时，重设圈定基准存量。
  useEffect(() => {
    if (region && state.step === 0) setRegionStartSand(stockInRegion(state, region));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [region, state.step]);

  function pushStep() {
    const result = stepDune(current.current, region);
    current.current = result.state;
    setFrames((prev) => [...prev, toFrame(result.state)].slice(-MAX_FRAMES));
    setBudgets((prev) => [...prev, result.budget].slice(-MAX_FRAMES));
    setCursor((prev) => Math.min(prev + 1, MAX_FRAMES - 1));
  }
  const pushStepRef = useRef(pushStep);
  pushStepRef.current = pushStep;

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => pushStepRef.current(), 140);
    return () => clearInterval(timer);
  }, [running]);

  function seek(i: number) {
    setRunning(false);
    setCursor(Math.max(0, Math.min(frames.length - 1, i)));
  }

  function reset(to?: DuneState) {
    setRunning(false);
    const base = to ? cloneState(to) : cloneState(initial);
    setInitial(base);
    const frame = toFrame(base);
    setFrames([frame]);
    setBudgets([]);
    setCursor(0);
    current.current = fromFrame(frame, base.config);
  }

  function loadPreset(factory: (size: number) => DuneState) {
    setRunning(false);
    const base = factory(size);
    setInitial(base);
    const frame = toFrame(base);
    setFrames([frame]);
    setBudgets([]);
    setCursor(0);
    setSaved(undefined);
    setShowCompare(false);
    current.current = fromFrame(frame, base.config);
  }

  function paint(gx: number, gy: number, radius: number, tool: Brush) {
    if (running || cursor !== 0) return;
    const next = sculpt(current.current, gx, gy, radius, 0.35, tool);
    current.current = next;
    setInitial(cloneState(next));
    setFrames([toFrame(next)]);
    setBudgets([]);
    setCursor(0);
  }

  function updateConfig(patch: Partial<WindConfig>) {
    setRunning(false);
    // 风况是驱动条件：改条件即回到第 0 步重开，保证回放帧与配置一致；
    // 深拷贝后再改，避免类型化数组与旧帧/对照快照共享引用。
    const base: DuneState = {
      ...cloneState(current.current),
      config: { ...current.current.config, ...patch },
      hops: [],
      step: 0,
      time: 0,
      outTotal: 0,
      inTotal: 0,
      air: createMass(current.current.size),
    };
    current.current = base;
    setInitial(cloneState(base));
    setFrames([toFrame(base)]);
    setBudgets([]);
    setCursor(0);
  }

  function chooseRegion(next: RidgeRegion) {
    setRegion(next);
    // 记录圈定时刻区域内存量，作为“较圈定时增减”的基准。
    setRegionStartSand(stockInRegion(current.current, next));
  }

  function saveSnapshot() {
    setSaved({
      name: "对照实验",
      initial: cloneState(initial),
      frames: cloneState(frames),
      config: { ...initial.config },
    });
  }

  const compareState = useMemo<DuneState | undefined>(() => {
    if (!showCompare || !saved) return undefined;
    const frame = saved.frames[Math.min(cursor, saved.frames.length - 1)];
    return fromFrame(frame, saved.config);
  }, [showCompare, saved, cursor]);

  return {
    state,
    initial,
    frames,
    budgets,
    cursor,
    running,
    region,
    crest,
    latest,
    residual,
    labelError,
    initialSand,
    regionStartSand,
    saved,
    compareState,
    showCompare,
    step: pushStep,
    toggle: () => setRunning((v) => !v),
    seek,
    reset: () => reset(),
    paint,
    updateConfig,
    chooseRegion,
    setRegion,
    saveSnapshot,
    toggleCompare: () => setShowCompare((v) => !v),
    loadGap: () => loadPreset(gapTerrain),
    loadFlat: () => loadPreset(flatTerrain),
  };
}

export type DuneExperimentApi = ReturnType<typeof useDuneExperiment>;
export type { ViewLayer };
