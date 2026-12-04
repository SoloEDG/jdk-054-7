import type { DuneState, WindConfig } from "../../../shared/types";
import { GAP_BOOST, HEIGHT_COEF, SHIELD_DECAY, SHIELD_SCALE, WAKE_MIN } from "./constants";

/** 当前步的风向：交替模式按周期在主风向与其反向之间切换。 */
export function currentDirection(config: WindConfig, step: number): 1 | -1 {
  if (config.mode === "steady") return config.direction;
  const half = Math.max(1, Math.floor(config.period / 2));
  return Math.floor(step / half) % 2 === 0 ? config.direction : (config.direction * -1 as 1 | -1);
}

const idx = (x: number, y: number, size: number) => y * size + x;

/**
 * 依据当前地形重算风场。三个效应叠加：
 *  1) 随高度变化：对数风廓线的线性近似，脊顶风大、洼地风小；
 *  2) 地形背风区：沿风向扫描上游遮蔽包络线，落在包络线下方的格进入庇护（弱风区）；
 *  3) 窄缺口加速：横向被两侧高地夹住的低洼走廊形成穿堂风。
 * 改高山脊后调用本函数，背风区立即重算。
 */
export function recomputeWind(state: DuneState, direction: 1 | -1): void {
  const { size, bed, sand, windSpeed, windDir, shelter } = state;
  const height = new Float32Array(size * size);
  let meanHeight = 0;
  for (let i = 0; i < height.length; i++) {
    height[i] = bed[i] + sand.total[i];
    meanHeight += height[i];
  }
  meanHeight /= height.length;

  for (let y = 0; y < size; y++) {
    // 沿风向逐列扫描，维护上游遮蔽包络 envelope。
    let envelope = -Infinity;
    for (let k = 0; k < size; k++) {
      const x = direction === 1 ? k : size - 1 - k;
      const i = idx(x, y, size);
      const h = height[i];
      if (envelope === -Infinity) {
        envelope = h;
        shelter[i] = 1;
      } else {
        envelope = Math.max(h, envelope - SHIELD_DECAY);
        const depth = Math.max(0, envelope - h);
        // 背风庇护系数：藏得越深风越小，下限 WAKE_MIN。
        shelter[i] = Math.max(WAKE_MIN, Math.exp(-depth / SHIELD_SCALE));
      }
      windDir[i] = direction;
    }
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = idx(x, y, size);
      const h = height[i];
      // 窄缺口：横向邻格都明显高于本格时，风被挤入缺口加速。
      let flankHigh = 0;
      let flankCount = 0;
      if (y > 0) {
        flankHigh += height[idx(x, y - 1, size)] - h;
        flankCount++;
      }
      if (y < size - 1) {
        flankHigh += height[idx(x, y + 1, size)] - h;
        flankCount++;
      }
      const flankMean = flankCount ? flankHigh / flankCount : 0;
      const gapFactor = 1 + GAP_BOOST * Math.max(0, Math.min(1, flankMean / 1.2));
      // 随高度变化的风（对数廓线近似，高程以全场均值为参照）。
      const heightFactor = 1 + HEIGHT_COEF * (h - meanHeight);
      windSpeed[i] = Math.max(
        0.02,
        state.config.strength * heightFactor * shelter[i] * gapFactor,
      );
    }
  }
}
