import { WindConfig } from "../../../shared/types";
import type { DuneState } from "../../../shared/types";
import { addMass, createMass } from "../../../shared/mass";
import { recomputeWind } from "./wind";

export const DEFAULT_WIND: WindConfig = {
  strength: 1.05,
  direction: 1,
  mode: "steady",
  period: 12,
  inflow: 0,
  threshold: 0.62,
};

function labelForX(x: number, size: number): number {
  const f = x / size;
  if (f < 0.34) return 0; // 上游物源
  if (f < 0.67) return 1; // 中场物源
  return 2; // 下游物源
}

function seedSand(state: DuneState, amountAt: (x: number, y: number) => number) {
  const { size, sand } = state;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const amount = amountAt(x, y);
      if (amount > 0) addMass(sand, y * size + x, amount, labelForX(x, size));
    }
  }
}

/**
 * 缺口地形：一道横向沙脊（实为覆沙基脊）中间留窄缺口，
 * 缺口既是穿风加速通道，也会接收两侧脊坡滚下的沙。
 */
export function gapTerrain(size = 64): DuneState {
  const bed = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const fx = x / size;
      const fy = y / size;
      // 中段横向脊，缺口位于 y 方向中部约 6 格宽；沿风向收窄使脊后形成可滑塌的陡坡。
      const ridgeCenter = 0.42 + 0.03 * Math.sin(fy * 9);
      const ridge = 2.6 * Math.exp(-Math.pow((fx - ridgeCenter) / 0.045, 2));
      const gap = Math.exp(-Math.pow((fy - 0.5) / 0.062, 2));
      bed[y * size + x] = 0.25 + ridge * (1 - 0.82 * gap) + 0.05 * Math.sin(fx * 21 + fy * 17);
    }
  }
  const state = bareState(size, bed);
  // 上游铺可蚀沙层（可被吹蚀、可耗尽），缺口底部也铺薄沙。
  seedSand(state, (x, y) => {
    const fx = x / size;
    const fy = y / size;
    const sheet = 1.15 * Math.exp(-Math.pow((fx - 0.14) / 0.1, 2));
    const gapFloor = 0.5 * Math.exp(-Math.pow((fy - 0.5) / 0.09, 2)) * (fx > 0.3 && fx < 0.6 ? 1 : 0);
    return Math.max(0, sheet + gapFloor);
  });
  recomputeWind(state, state.config.direction);
  return state;
}

/** 平坦干沙床：均匀薄沙层加两处小沙堆，用于观察沙丘自行迁移。 */
export function flatTerrain(size = 64): DuneState {
  const bed = new Float32Array(size * size);
  for (let i = 0; i < bed.length; i++) bed[i] = 0.2;
  const state = bareState(size, bed);
  seedSand(state, (x, y) => {
    const fx = x / size;
    const fy = y / size;
    const base = 0.55;
    const moundA = 1.5 * Math.exp(-((fx - 0.24) ** 2 + (fy - 0.35) ** 2) / 0.012);
    const moundB = 1.1 * Math.exp(-((fx - 0.3) ** 2 + (fy - 0.7) ** 2) / 0.02);
    return base + moundA + moundB;
  });
  recomputeWind(state, state.config.direction);
  return state;
}

function bareState(size: number, bed: Float32Array): DuneState {
  const n = size * size;
  return {
    size,
    bed,
    sand: createMass(n),
    air: createMass(n),
    windSpeed: new Float32Array(n),
    windDir: new Int8Array(n),
    shelter: new Float32Array(n).fill(1),
    hops: [],
    time: 0,
    step: 0,
    config: { ...DEFAULT_WIND },
    outTotal: 0,
    inTotal: 0,
  };
}
