import type { DuneState, StepBudget } from "../../../shared/types";
import { transferPart } from "../../../shared/mass";
import { AVALANCHE_SWEEPS, REPOSE_SLOPE } from "./constants";

/**
 * 背风面滑塌：地表（基底 + 可蚀表层）相邻高差超过休止角 34° 时，
 * 把超出部分的表层沙搬到下坡格。只搬运可蚀沙，基岩不动；
 * 横向（y 向）同样适用，因此脊两侧的沙会滚进中间的窄缺口。
 * 多次松弛扫描后坡面回到休止角附近，沙量在格间严格守恒。
 */
export function avalanche(state: DuneState, budget: StepBudget, regionMask?: Uint8Array): void {
  const { size, bed, sand } = state;
  const surface = (i: number) => bed[i] + sand.total[i];

  for (let sweep = 0; sweep < AVALANCHE_SWEEPS; sweep++) {
    // 交替扫描方向，避免单方向的系统偏差。
    const reverse = sweep % 2 === 1;
    for (let y = reverse ? size - 1 : 0; reverse ? y >= 0 : y < size; y += reverse ? -1 : 1) {
      for (let x = reverse ? size - 1 : 0; reverse ? x >= 0 : x < size; x += reverse ? -1 : 1) {
        const i = y * size + x;
        if (sand.total[i] <= 1e-9) continue;
        const hi = surface(i);
        const neighbours = [
          x > 0 ? i - 1 : -1,
          x < size - 1 ? i + 1 : -1,
          y > 0 ? i - size : -1,
          y < size - 1 ? i + size : -1,
        ].filter((j) => j >= 0);

        for (const j of neighbours) {
          const drop = hi - surface(j);
          if (drop <= REPOSE_SLOPE) continue;
          // 削到恰好休止角所需搬走的沙量；不超过源格存量。
          const excess = (drop - REPOSE_SLOPE) * 0.5;
          const moved = transferPart(sand, i, sand, j, Math.min(excess, sand.total[i]));
          if (moved > 0) {
            budget.avalanched += moved;
            if (regionMask) {
              const a = regionMask[i] === 1;
              const b = regionMask[j] === 1;
              if (a !== b) budget.regionNet = (budget.regionNet ?? 0) + (b ? moved : -moved);
            }
          }
        }
      }
    }
  }
}
