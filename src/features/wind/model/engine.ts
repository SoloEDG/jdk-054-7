import { LABEL_COUNT, type CrestPoint, type DuneFrame, type DuneState, type RidgeRegion, type StepBudget } from "../../../shared/types";
import { addMass, cloneField, cloneMass, massTotal } from "../../../shared/mass";
import { DT_HOURS } from "./constants";
import { currentDirection, recomputeWind } from "./wind";
import { entrain, saltation } from "./saltation";
import { avalanche } from "./avalanche";

export function regionMask(size: number, region: RidgeRegion): Uint8Array {
  const mask = new Uint8Array(size * size);
  const x0 = Math.max(0, Math.min(size - 1, Math.floor(region.x0)));
  const x1 = Math.max(0, Math.min(size - 1, Math.floor(region.x1)));
  const y0 = Math.max(0, Math.min(size - 1, Math.floor(region.y0)));
  const y1 = Math.max(0, Math.min(size - 1, Math.floor(region.y1)));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) mask[y * size + x] = 1;
  }
  return mask;
}

/** 在圈定区域内逐横向行取最高点，连成可跟踪的脊线。 */
export function crestLine(state: DuneState, region: RidgeRegion): CrestPoint[] {
  const { size, bed, sand } = state;
  const x0 = Math.max(0, Math.floor(region.x0));
  const x1 = Math.min(size - 1, Math.floor(region.x1));
  const y0 = Math.max(0, Math.floor(region.y0));
  const y1 = Math.min(size - 1, Math.floor(region.y1));
  const points: CrestPoint[] = [];
  for (let y = y0; y <= y1; y += 2) {
    let bestX = x0;
    let bestH = -Infinity;
    for (let x = x0; x <= x1; x++) {
      const i = y * size + x;
      const h = bed[i] + sand.total[i];
      if (h > bestH) {
        bestH = h;
        bestX = x;
      }
    }
    points.push({ x: bestX, y, h: bestH });
  }
  return points;
}

/** 脊线的平均 x 位置与平均高程，用于量化“沙丘迁移了多少”。 */
export function crestSummary(points: CrestPoint[]): { x: number; h: number } {
  if (points.length === 0) return { x: NaN, h: NaN };
  let sx = 0;
  let sh = 0;
  for (const p of points) {
    sx += p.x;
    sh += p.h;
  }
  return { x: sx / points.length, h: sh / points.length };
}

/** 区域内当前沙量（表层 + 空中）。 */
export function regionSand(state: DuneState, mask: Uint8Array): number {
  let sum = 0;
  for (let i = 0; i < mask.length; i++) {
    if (mask[i]) sum += state.sand.total[i] + state.air.total[i];
  }
  return sum;
}

/** 上风边界注入风成沙：来沙登记为 inflow 物源标签。 */
function applyInflow(state: DuneState, direction: 1 | -1, budget: StepBudget): void {
  const { size, config, air } = state;
  if (config.inflow <= 0) return;
  for (let y = 0; y < size; y++) {
    const x = direction === 1 ? 0 : size - 1;
    const jitter = 0.85 + 0.3 * Math.abs(Math.sin(y * 12.9898 + state.step * 78.233));
    addMass(air, y * size + x, config.inflow * jitter, 3);
    budget.inflow += config.inflow * jitter;
    state.inTotal += config.inflow * jitter;
  }
}

function emptyBudget(step: number): StepBudget {
  return { step, entrained: 0, deposited: 0, avalanched: 0, inflow: 0, outflow: 0, regionNet: 0 };
}

export type StepResult = {
  state: DuneState;
  budget: StepBudget;
};

/** 清理浮点小残量：总量接近零的格元，台账一并清零，杜绝“幽灵标签”。 */
function sanitize(field: DuneState["sand"]): void {
  for (let i = 0; i < field.total.length; i++) {
    if (field.total[i] < 1e-8) {
      field.total[i] = 0;
      field.tracer.fill(0, i * LABEL_COUNT, (i + 1) * LABEL_COUNT);
    }
  }
}

/**
 * 推进一步的完整顺序：
 * 定风向 → 重算风场（改脊后背风区立即更新）→ 边界来沙 →
 * 风蚀起沙 → 跃移落下（出界计外流）→ 过陡背风面滑塌。
 * 空中未落地的沙保留在 air 场，下一步继续输送。
 */
export function stepDune(prev: DuneState, region?: RidgeRegion): StepResult {
  const state: DuneState = {
    ...prev,
    bed: cloneField(prev.bed),
    sand: cloneMass(prev.sand),
    air: cloneMass(prev.air),
    windSpeed: cloneField(prev.windSpeed),
    windDir: new Int8Array(prev.windDir),
    shelter: cloneField(prev.shelter),
    hops: [],
  };
  const direction = currentDirection(state.config, state.step);
  recomputeWind(state, direction);
  const mask = region ? regionMask(state.size, region) : undefined;
  const budget = emptyBudget(state.step);

  applyInflow(state, direction, budget);
  entrain(state, budget);
  saltation(state, budget, mask);
  avalanche(state, budget, mask);
  sanitize(state.sand);
  sanitize(state.air);

  state.step += 1;
  state.time += DT_HOURS;
  return { state, budget };
}

/** 把当前状态压成回放帧（类型化数组独立拷贝，回放互不串扰）。 */
export function toFrame(state: DuneState): DuneFrame {
  return {
    time: state.time,
    step: state.step,
    bed: cloneField(state.bed),
    sand: cloneMass(state.sand),
    air: cloneMass(state.air),
    windSpeed: cloneField(state.windSpeed),
    windDir: new Int8Array(state.windDir),
    shelter: cloneField(state.shelter),
    hops: state.hops.map((h) => ({ ...h })),
    outTotal: state.outTotal,
    inTotal: state.inTotal,
  };
}

/** 回放帧还原成可渲染的完整状态（配置由调用方保留）。 */
export function fromFrame(frame: DuneFrame, config: DuneState["config"]): DuneState {
  return {
    size: Math.round(Math.sqrt(frame.bed.length)),
    bed: cloneField(frame.bed),
    sand: cloneMass(frame.sand),
    air: cloneMass(frame.air),
    windSpeed: cloneField(frame.windSpeed),
    windDir: new Int8Array(frame.windDir),
    shelter: cloneField(frame.shelter),
    hops: frame.hops.map((h) => ({ ...h })),
    time: frame.time,
    step: frame.step,
    config,
    outTotal: frame.outTotal,
    inTotal: frame.inTotal,
  };
}

/** 全局沙量守恒残差：当前地表 + 空中 + 累计外流 - 初始总量 - 累计入流。 */
export function conservationResidual(state: DuneState, initialSand: number): number {
  return massTotal(state.sand) + massTotal(state.air) + state.outTotal - initialSand - state.inTotal;
}

/** 按物源标签核对台账：标签分量之和必须等于总沙量。 */
export function tracerError(field: DuneState["sand"]): number {
  let error = 0;
  for (let i = 0; i < field.total.length; i++) {
    let labelSum = 0;
    for (let k = 0; k < LABEL_COUNT; k++) labelSum += field.tracer[i * LABEL_COUNT + k];
    error += Math.abs(labelSum - field.total[i]);
  }
  return error;
}
