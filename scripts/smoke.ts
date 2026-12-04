/**
 * 浏览器侧冒烟测试：在最小 Canvas 2D 桩上跑通全部图层渲染路径，
 * 并验证回放帧、对照实验、区域脊线在“同初始沙量”下的完整数据流。
 */
import { massTotal } from "../src/shared/mass";
import { drawDunes } from "../src/features/wind/lib/drawDunes";
import {
  crestLine,
  fromFrame,
  gapTerrain,
  stepDune,
  toFrame,
} from "../src/features/wind";
import type { ViewLayer } from "../src/shared/types";

// 最小 Canvas 桩：只记录调用次数，足够让渲染函数跑完全部分支。
class CtxStub {
  calls = 0;
  fillStyle = "";
  strokeStyle = "";
  lineWidth = 1;
  fillRect() {
    this.calls++;
  }
  strokeRect() {
    this.calls++;
  }
  beginPath() {
    this.calls++;
  }
  moveTo() {}
  lineTo() {}
  stroke() {
    this.calls++;
  }
  arc() {
    this.calls++;
  }
  fill() {
    this.calls++;
  }
  setLineDash() {}
}
class CanvasStub {
  width = 0;
  height = 0;
  ctx = new CtxStub();
  getContext() {
    return this.ctx;
  }
}

let failures = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) console.log(`  ✓ ${name}`);
  else {
    failures++;
    console.error(`  ✗ ${name} ${detail}`);
  }
}

console.log("A. 渲染层冒烟（五个图层全覆盖）");
{
  const base = gapTerrain(32);
  const region = { x0: 6, y0: 6, x1: 26, y1: 26 };
  // 先跑几步制造空中沙、跃移轨迹与非平凡风场。
  let state = base;
  for (let s = 0; s < 6; s++) state = stepDune(state, region).state;
  const crest = crestLine(state, region);
  const layers: ViewLayer[] = ["terrain", "sand", "air", "wind", "source"];
  for (const layer of layers) {
    const canvas = new CanvasStub();
    drawDunes(canvas as unknown as HTMLCanvasElement, state, {
      layer,
      region,
      crest,
      showHops: true,
    });
    check(`图层 ${layer} 完成整盘绘制`, canvas.width === 32 * Math.max(5, Math.floor(560 / 32)) && canvas.ctx.calls > 200,
      `width=${canvas.width} calls=${canvas.ctx.calls}`);
  }
  // 无区域、无跃移的分支也不应抛错。
  const canvas = new CanvasStub();
  drawDunes(canvas as unknown as HTMLCanvasElement, state, { layer: "terrain", showHops: false });
  check("无区域/无跃移分支正常", canvas.ctx.calls > 0);
}

console.log("B. 回放帧与对照实验数据流");
{
  const initial = gapTerrain(32);
  const initialSand = massTotal(initial.sand);
  const frames = [toFrame(initial)];
  let current = initial;
  for (let s = 0; s < 10; s++) {
    current = stepDune(current).state;
    frames.push(toFrame(current));
  }
  // 任意游标还原。
  for (const k of [0, 5, 10]) {
    const restored = fromFrame(frames[k], initial.config);
    check(`第 ${k} 帧可还原且 step 正确`, restored.step === frames[k].step, `step=${restored.step}`);
  }
  // 对照：同一份初始帧，仅切换风模式。
  const control = fromFrame(frames[0], { ...initial.config, mode: "alternate", period: 8 });
  check("对照盘初始沙量与主盘严格相同", massTotal(control.sand) === initialSand);
  let alt = control;
  for (let s = 0; s < 10; s++) alt = stepDune(alt).state;
  check("对照盘独立演化（不污染主盘帧）", alt.step === 10 && frames.length === 11);
}

console.log("");
if (failures === 0) console.log("冒烟测试通过 ✅");
else {
  console.error(`${failures} 项失败 ❌`);
  process.exit(1);
}
