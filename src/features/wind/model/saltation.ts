import { LABEL_COUNT, type DuneState, type StepBudget } from "../../../shared/types";
import { addMass, createMass, transferPart } from "../../../shared/mass";
import {
  DEPOSITION_RATE,
  ENTRAIN_CAP,
  ENTRAIN_COEF,
  HOP_MAX,
  HOP_MIN,
  LATERAL_SPREAD,
  MAX_HOP_VIEWS,
} from "./constants";

/**
 * 风蚀起沙：只有当地剪切（以风速代理）超过阈值、且格内仍有可耗表层沙时才起飞。
 * 起飞量同时受“可耗沙量”限速，沙被吹净的格子不再供沙。
 */
export function entrain(state: DuneState, budget: StepBudget): void {
  const { size, sand, air, windSpeed, config } = state;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const available = sand.total[i];
      if (available <= 1e-9) continue;
      const excess = windSpeed[i] - config.threshold;
      if (excess <= 0) continue;
      const wanted = ENTRAIN_COEF * excess * excess;
      const amount = Math.min(available * ENTRAIN_CAP, wanted);
      const moved = transferPart(sand, i, air, i, amount);
      budget.entrained += moved;
    }
  }
}

type Branch = { y: number; fraction: number };

/**
 * 跃移输送：空中沙沿风向跳跃 2~6 格，可越过沙脊在背风侧落下；
 * 走出网格的轨迹计入外流（空中尚未落地的沙有明确去向）。
 * 使用独立缓冲累积落点，保证每团沙每步只跳跃一次，与扫描顺序无关。
 */
export function saltation(
  state: DuneState,
  budget: StepBudget,
  regionMask?: Uint8Array,
): void {
  const { size, air, windSpeed, windDir, config } = state;
  const origins: number[] = [];
  for (let i = 0; i < air.total.length; i++) {
    if (air.total[i] > 1e-9) origins.push(i);
  }
  if (origins.length === 0) return;

  // 快照本步起跳的全部空中沙并腾空原场，落点写入缓冲。
  const snapshots = origins.map((i) => {
    const base = i * LABEL_COUNT;
    const tracers = new Float32Array(LABEL_COUNT);
    for (let k = 0; k < LABEL_COUNT; k++) tracers[k] = air.tracer[base + k];
    const mass = air.total[i];
    air.total[i] = 0;
    air.tracer.fill(0, base, base + LABEL_COUNT);
    return { i, mass, tracers };
  });

  const retained = createMass(size * size);
  const deposit = createMass(size * size);
  const hops: DuneState["hops"] = [];
  let outflow = 0;

  for (const snap of snapshots) {
    const x0 = snap.i % size;
    const y0 = (snap.i / size) | 0;
    const dir = (windDir[snap.i] || 1) as 1 | -1;
    const normalized = Math.min(1, windSpeed[snap.i] / Math.max(0.01, config.strength));
    const length = Math.max(
      HOP_MIN,
      Math.min(HOP_MAX, Math.round(HOP_MIN + normalized * (HOP_MAX - HOP_MIN))),
    );

    const branches: Branch[] = [{ y: y0, fraction: 1 - LATERAL_SPREAD }];
    const sideFraction = LATERAL_SPREAD / (y0 > 0 && y0 < size - 1 ? 2 : 1);
    if (y0 > 0) branches.push({ y: y0 - 1, fraction: sideFraction });
    if (y0 < size - 1) branches.push({ y: y0 + 1, fraction: sideFraction });

    for (const branch of branches) {
      const branchMass = snap.mass * branch.fraction;
      if (branchMass <= 1e-12) continue;
      const xLand = x0 + dir * length;
      const inDomain = xLand >= 0 && xLand < size;
      const originInside = regionMask ? regionMask[snap.i] === 1 : false;

      if (!inDomain) {
        // 整团跃移出界：逐标签计入外流，台账不丢。
        outflow += branchMass;
        for (let k = 0; k < LABEL_COUNT; k++) {
          state.outTotal += snap.tracers[k] * branch.fraction;
        }
        if (regionMask && originInside) budget.regionNet = (budget.regionNet ?? 0) - branchMass;
        if (hops.length < MAX_HOP_VIEWS) {
          hops.push({
            x0,
            y0,
            x1: xLand,
            y1: branch.y,
            progress: 0,
            load: branchMass,
          });
        }
        continue;
      }

      const j = branch.y * size + xLand;
      const landInside = regionMask ? regionMask[j] === 1 : false;
      const settled = branchMass * DEPOSITION_RATE;
      for (let k = 0; k < LABEL_COUNT; k++) {
        const comp = snap.tracers[k] * branch.fraction;
        if (comp <= 0) continue;
        addMass(deposit, j, comp * DEPOSITION_RATE, k);
        addMass(retained, j, comp * (1 - DEPOSITION_RATE), k);
      }
      budget.deposited += settled;
      if (regionMask && originInside !== landInside) {
        budget.regionNet = (budget.regionNet ?? 0) + (landInside ? branchMass : -branchMass);
      }
      if (hops.length < MAX_HOP_VIEWS) {
        hops.push({ x0, y0, x1: xLand, y1: branch.y, progress: 0, load: branchMass });
      }
    }
  }

  // 合并缓冲：落沙回地表，未落地的继续悬空（下一步仍有去处）。
  for (let i = 0; i < size * size; i++) {
    if (deposit.total[i] > 0) {
      const base = i * LABEL_COUNT;
      for (let k = 0; k < LABEL_COUNT; k++) {
        if (deposit.tracer[base + k] > 0) addMass(state.sand, i, deposit.tracer[base + k], k);
      }
    }
    if (retained.total[i] > 0) {
      const base = i * LABEL_COUNT;
      for (let k = 0; k < LABEL_COUNT; k++) {
        if (retained.tracer[base + k] > 0) addMass(state.air, i, retained.tracer[base + k], k);
      }
    }
  }
  budget.outflow += outflow;
  state.hops = hops;
}
