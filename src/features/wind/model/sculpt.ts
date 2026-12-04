import type { Brush, DuneState } from "../../../shared/types";
import { addMass, cloneMass, withdrawMass } from "../../../shared/mass";
import { currentDirection, recomputeWind } from "./wind";

/**
 * 地形塑形。抬升/降低改的是不可蚀基底；加沙/抽沙改的是可耗表层。
 * 每次塑形后立即重算风场，背风区与缺口加速随地形即时更新。
 */
export function sculpt(
  state: DuneState,
  cx: number,
  cy: number,
  radius: number,
  strength: number,
  tool: Brush,
): DuneState {
  const next: DuneState = {
    ...state,
    bed: new Float32Array(state.bed),
    sand: cloneMass(state.sand),
    air: cloneMass(state.air),
    windSpeed: new Float32Array(state.windSpeed),
    windDir: new Int8Array(state.windDir),
    shelter: new Float32Array(state.shelter),
    hops: [],
  };
  const { size } = next;
  for (let y = Math.max(0, Math.floor(cy - radius)); y < Math.min(size, cy + radius + 1); y++) {
    for (let x = Math.max(0, Math.floor(cx - radius)); x < Math.min(size, cx + radius + 1); x++) {
      const distance = Math.hypot(x - cx, y - cy);
      if (distance > radius) continue;
      const i = y * size + x;
      const delta = strength * (1 - distance / radius);
      if (tool === "raise") next.bed[i] += delta;
      if (tool === "lower") next.bed[i] = Math.max(0, next.bed[i] - delta);
      // 手动加沙按该列位置登记物源标签，保证“画面里长出的沙丘能找到来料”。
      if (tool === "addSand") {
        const label = x / size < 0.34 ? 0 : x / size < 0.67 ? 1 : 2;
        addMass(next.sand, i, delta, label);
      }
      if (tool === "removeSand") {
        withdrawMass(next.sand, i, delta);
      }
    }
  }
  recomputeWind(next, currentDirection(next.config, next.step));
  return next;
}
