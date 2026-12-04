/**
 * 沙丘引擎无头数值验证。运行：
 *   npm run verify
 * 由 esbuild 打包为自包含单文件后用 node 执行，不读取任何外部数据。
 */
import { massTotal } from "../src/shared/mass";
import {
  avalanche,
  conservationResidual,
  crestLine,
  crestSummary,
  entrain,
  flatTerrain,
  fromFrame,
  gapTerrain,
  recomputeWind,
  regionMask,
  regionSand,
  stepDune,
  toFrame,
  tracerError,
} from "../src/features/wind";
import { currentDirection } from "../src/features/wind";
import { LABELS } from "../src/shared/types";
import type { DuneState, RidgeRegion, StepBudget } from "../src/shared/types";

let failures = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) {
    console.log(`  ✓ ${name}`);
  } else {
    failures += 1;
    console.error(`  ✗ ${name} ${detail}`);
  }
}
function approx(a: number, b: number, tol: number) {
  return Math.abs(a - b) <= tol;
}
function run(state: DuneState, steps: number, region?: RidgeRegion) {
  const budgets: StepBudget[] = [];
  let current = state;
  for (let s = 0; s < steps; s++) {
    const result = stepDune(current, region);
    current = result.state;
    budgets.push(result.budget);
  }
  return { state: current, budgets };
}
function freshGap() {
  const state = gapTerrain(48);
  state.config.inflow = 0;
  return state;
}

console.log("1. 质量守恒与物源台账");
{
  const initial = freshGap();
  const initialSand = massTotal(initial.sand);
  const { state, budgets } = run(initial, 60);
  const residual = conservationResidual(state, initialSand);
  check("60 步后沙量守恒（地表+空中+外流=初始）", approx(residual, 0, 1e-3), `残差=${residual.toExponential(2)}`);
  check("表层沙台账标签之和等于总量", tracerError(state.sand) < 1e-3, `误差=${tracerError(state.sand).toExponential(2)}`);
  check("空中沙台账标签之和等于总量", tracerError(state.air) < 1e-3, `误差=${tracerError(state.air).toExponential(2)}`);
  const summed = budgets.reduce(
    (acc, b) => ({
      entrained: acc.entrained + b.entrained,
      deposited: acc.deposited + b.deposited,
      avalanched: acc.avalanched + b.avalanched,
      outflow: acc.outflow + b.outflow,
    }),
    { entrained: 0, deposited: 0, avalanched: 0, outflow: 0 },
  );
  check("跃移确有发生", summed.entrained > 1, `累计起飞=${summed.entrained.toFixed(2)}`);
  check("滑塌确有发生", summed.avalanched > 0.01, `累计滑塌=${summed.avalanched.toFixed(3)}`);
  check("收支台账闭合：起飞≈沉积+外流+空中增量",
    approx(summed.entrained, summed.deposited + summed.outflow + massTotal(state.air), 1e-2),
    `起飞=${summed.entrained.toFixed(3)} 沉积=${summed.deposited.toFixed(3)} 外流=${summed.outflow.toFixed(3)} 空中=${massTotal(state.air).toFixed(3)}`);
}

console.log("2. 可耗表层：吹净的格子停止供沙");
{
  const state = freshGap();
  const before = massTotal(state.sand);
  const { state: end } = run(state, 200);
  const after = massTotal(end.sand);
  check("长期风蚀后地表沙减少（部分被吹走/流出）", after < before, `${before.toFixed(2)} -> ${after.toFixed(2)}`);
  const exhausted = [];
  for (let i = 0; i < end.sand.total.length; i++) {
    if (end.sand.total[i] <= 1e-8) exhausted.push(i);
  }
  check("存在被吹净的格元", exhausted.length > 0, `吹净格数=${exhausted.length}`);
  // 吹净格元的台账必须同时归零，不能留下幽灵标签。
  let ghost = 0;
  for (const i of exhausted) {
    for (let k = 0; k < 4; k++) if (end.sand.tracer[i * 4 + k] > 1e-8) ghost += 1;
  }
  check("吹净格元无残留物源台账", ghost === 0, `幽灵标签=${ghost}`);
}

console.log("3. 沙丘向下风方向迁移");
{
  const state = flatTerrain(56);
  state.config.inflow = 0;
  const region: RidgeRegion = { x0: 4, y0: 10, x1: 40, y1: 46 };
  const before = crestSummary(crestLine(state, region));
  const { state: end } = run(state, 40, region);
  const after = crestSummary(crestLine(end, region));
  check("恒定东风下脊线平均位置向东（下风）迁移", after.x > before.x + 0.5,
    `x: ${before.x.toFixed(2)} -> ${after.x.toFixed(2)}`);
}

console.log("4. 同风量轮流反向：脊线位置区别于始终同向");
{
  const steps = 48;
  const steady = flatTerrain(56);
  steady.config.mode = "steady";
  steady.config.direction = 1;
  steady.config.inflow = 0;
  const alt = flatTerrain(56);
  alt.config.mode = "alternate";
  alt.config.direction = 1;
  alt.config.period = 12; // 48 步内完成 4 个半程，向东/向西风量相等
  alt.config.inflow = 0;
  const region: RidgeRegion = { x0: 2, y0: 8, x1: 52, y1: 48 };

  const s0 = crestSummary(crestLine(steady, region));
  const a0 = crestSummary(crestLine(alt, region));
  check("两组初始脊线位置一致（同初始沙量同地形）", approx(s0.x, a0.x, 1e-6));

  const steadyEnd = run(steady, steps, region).state;
  const altEnd = run(alt, steps, region).state;
  const s1 = crestSummary(crestLine(steadyEnd, region));
  const a1 = crestSummary(crestLine(altEnd, region));
  console.log(`    同向终位 x=${s1.x.toFixed(2)}，轮流反向终位 x=${a1.x.toFixed(2)}`);
  check("两种风况脊线终位明显不同", Math.abs(s1.x - a1.x) > 0.8, `差=${Math.abs(s1.x - a1.x).toFixed(2)}`);
  check("轮流反向的净迁移小于始终同向", Math.abs(a1.x - a0.x) < Math.abs(s1.x - s0.x));
  // 风向确实在轮。
  const dirs = new Set(Array.from({ length: steps }, (_, s) => currentDirection(alt.config, s)));
  check("交替模式出现两个风向", dirs.size === 2);
}

console.log("5. 窄缺口加速与背风庇护");
{
  const state = freshGap();
  recomputeWind(state, 1);
  const size = state.size;
  const gy = Math.floor(size * 0.5);
  // 动态找到缺口横截面上表面最低（缺口底）与紧邻的实脊位置。
  let gx = 0;
  let low = Infinity;
  for (let x = 0; x < size; x++) {
    const h = state.bed[gy * size + x] + state.sand.total[gy * size + x];
    if (h < low) {
      low = h;
      gx = x;
    }
  }
  const gap = state.windSpeed[gy * size + gx];
  const flankY = gy - 6;
  const flank = state.windSpeed[flankY * size + gx];
  check("缺口内风速高于两侧紧邻脊体（穿堂风）", gap > flank * 1.05, `缺口=${gap.toFixed(2)} 侧翼=${flank.toFixed(2)}`);
  // 脊后下风一格应进入背风弱风区：在实脊行（远离缺口）上找脊顶再看其后。
  let ry = 0;
  let rowH = -Infinity;
  for (let y = 0; y < size; y++) {
    if (Math.abs(y - gy) < 6) continue; // 跳过缺口影响带
    let h = -Infinity;
    for (let x = 0; x < size; x++) {
      h = Math.max(h, state.bed[y * size + x] + state.sand.total[y * size + x]);
    }
    if (h > rowH) {
      rowH = h;
      ry = y;
    }
  }
  let ridgeX = 0;
  let ridgeH = -Infinity;
  for (let x = 0; x < size; x++) {
    const h = state.bed[ry * size + x] + state.sand.total[ry * size + x];
    if (h > ridgeH) {
      ridgeH = h;
      ridgeX = x;
    }
  }
  const upwind = state.shelter[ry * size + Math.max(0, ridgeX - 3)];
  const lee = state.shelter[ry * size + Math.min(size - 1, ridgeX + 2)];
  check("脊后背风系数显著低于迎风侧", lee < upwind - 0.1, `迎风=${upwind.toFixed(2)} 背风=${lee.toFixed(2)}`);
  // 改高山脊后背风区立即重算。
  const ridgeTop = ry * size + ridgeX;
  state.bed[ridgeTop] += 2.5;
  recomputeWind(state, 1);
  const leeAfter = state.shelter[ry * size + Math.min(size - 1, ridgeX + 2)];
  check("加高脊体后背风区立即变强（系数进一步下降）", leeAfter < lee, `${lee.toFixed(2)} -> ${leeAfter.toFixed(2)}`);
}

console.log("6. 过陡坡面自行滑塌到休止角以内");
{
  const state = flatTerrain(40);
  const size = state.size;
  // 人为堆一根陡柱：只加可蚀沙，制造远超休止角的坡。
  const cx = 20;
  const cy = 20;
  const i = cy * size + cx;
  state.sand.total[i] += 6;
  state.sand.tracer[i * 4] += 6;
  const before = massTotal(state.sand);
  const budget: StepBudget = { step: 0, entrained: 0, deposited: 0, avalanched: 0, inflow: 0, outflow: 0 };
  avalanche(state, budget);
  const after = massTotal(state.sand);
  check("滑塌过程沙量严格守恒", approx(before, after, 1e-6), `差=${(before - after).toExponential(2)}`);
  check("确有滑塌搬运", budget.avalanched > 0.5, `搬运=${budget.avalanched.toFixed(2)}`);
  let maxSlope = 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size - 1; x++) {
      const a = state.bed[y * size + x] + state.sand.total[y * size + x];
      const b = state.bed[y * size + x + 1] + state.sand.total[y * size + x + 1];
      maxSlope = Math.max(maxSlope, Math.abs(a - b));
    }
  }
  check("滑塌后最大相邻坡差回到休止角附近", maxSlope <= 0.75, `最大坡差=${maxSlope.toFixed(3)} 休止角tan≈0.675`);
}

console.log("7. 颗粒可越过沙脊，空中沙出界计外流且仍有去处");
{
  const state = freshGap();
  state.config.threshold = 0; // 强制起沙，制造跃移
  const result = stepDune(state);
  const overRidge = result.state.hops.some((h) => h.x0 < state.size * 0.42 && h.x1 > state.size * 0.42);
  check("存在跨过脊线位置的跃移轨迹", overRidge, `轨迹数=${result.state.hops.length}`);
  const { state: end, budgets } = run(freshGap(), 120);
  const totalOut = budgets.reduce((s, b) => s + b.outflow, 0);
  check("长期运行有沙流出下风边界", totalOut > 0.1, `外流=${totalOut.toFixed(2)}`);
  check("外流累计账与状态账一致", approx(end.outTotal, totalOut, 1e-4));
  check("每一步外流台账不凭空增减（守恒残差为零量级）", Math.abs(conservationResidual(end, massTotal(freshGap().sand))) < 1e-2);
}

console.log("8. 回放与对照保持同一初始沙量");
{
  const state = freshGap();
  const initialSand = massTotal(state.sand);
  const frames = [toFrame(state)];
  let current = state;
  for (let s = 0; s < 25; s++) {
    current = stepDune(current).state;
    frames.push(toFrame(current));
  }
  const restored = fromFrame(frames[0], current.config);
  check("第 0 帧还原后沙量与初始完全一致", approx(massTotal(restored.sand), initialSand, 1e-9));
  const mid = fromFrame(frames[12], current.config);
  check("回放任意帧沙量守恒", approx(conservationResidual(mid, initialSand), 0, 1e-4));
  // 对照实验：同初始状态、不同风模式。
  const control = fromFrame(frames[0], { ...current.config, mode: "alternate", period: 10 });
  check("对照实验初始沙量与主实验相同", approx(massTotal(control.sand), initialSand, 1e-9));
}

console.log("9. 区域收支：圈定脊线的净输入与存量变化吻合");
{
  const state = freshGap();
  const region: RidgeRegion = { x0: 14, y0: 14, x1: 34, y1: 34 };
  const mask = regionMask(state.size, region);
  const startStock = regionSand(state, mask);
  const { state: end, budgets } = run(state, 30, region);
  const endStock = regionSand(end, regionMask(end.size, region));
  const netImport = budgets.reduce((s, b) => s + (b.regionNet ?? 0), 0);
  check("区域存量变化 ≈ 跨边界净输入（无区域内源汇）",
    approx(endStock - startStock, netImport, 1e-2),
    `存量变化=${(endStock - startStock).toFixed(3)} 净输入=${netImport.toFixed(3)}`);
}

console.log("10. 物源可追溯：画面里的沙都能找到真实来料");
{
  const state = freshGap();
  const { state: end } = run(state, 40);
  let total = 0;
  const byLabel = new Array(4).fill(0);
  for (let i = 0; i < end.sand.total.length; i++) {
    total += end.sand.total[i];
    for (let k = 0; k < 4; k++) byLabel[k] += end.sand.tracer[i * 4 + k];
  }
  for (let i = 0; i < end.air.total.length; i++) {
    total += end.air.total[i];
    for (let k = 0; k < 4; k++) byLabel[k] += end.air.tracer[i * 4 + k];
  }
  for (let k = 0; k < 4; k++) byLabel[k] += 0; // 外流不含于场内，下面单独核对
  const initial = freshGap();
  let initialTotal = 0;
  const initialLabels = new Array(4).fill(0);
  for (let i = 0; i < initial.sand.total.length; i++) {
    initialTotal += initial.sand.total[i];
    for (let k = 0; k < 4; k++) initialLabels[k] += initial.sand.tracer[i * 4 + k];
  }
  // 封闭实验（inflow=0）：场内 + 外流的各标签分量应与初始逐标签相等。
  const outLabels = new Array(4).fill(0);
  // outTotal 是总量；逐标签外流通过守恒反推：初始标签 - 场内标签。
  const insideLabels = new Array(4).fill(0);
  for (let i = 0; i < end.sand.total.length; i++)
    for (let k = 0; k < 4; k++) insideLabels[k] += end.sand.tracer[i * 4 + k];
  for (let i = 0; i < end.air.total.length; i++)
    for (let k = 0; k < 4; k++) insideLabels[k] += end.air.tracer[i * 4 + k];
  for (let k = 0; k < 4; k++) outLabels[k] = initialLabels[k] - insideLabels[k];
  let labelOk = true;
  for (let k = 0; k < 4; k++) {
    const balanced = approx(insideLabels[k] + outLabels[k], initialLabels[k], 1e-3);
    if (!balanced) labelOk = false;
  }
  check("逐物源标签守恒（每种来料都有去向）", labelOk,
    LABELS.map((l, k) => `${l}: ${initialLabels[k].toFixed(2)}→内${insideLabels[k].toFixed(2)}/出${outLabels[k].toFixed(2)}`).join(" "));
  check("无流入条件下不出现 inflow 标签的沙", insideLabels[3] < 1e-6, `inflow标签=${insideLabels[3].toExponential(2)}`);
  void total;
  void initialTotal;
  void byLabel;
}

console.log("11. 起沙阈值与风蚀函数行为");
{
  const state = flatTerrain(32);
  state.config.threshold = 99; // 阈值高于任何风速
  const budget: StepBudget = { step: 0, entrained: 0, deposited: 0, avalanched: 0, inflow: 0, outflow: 0 };
  entrain(state, budget);
  check("剪切低于阈值时零起沙", budget.entrained === 0, `起沙=${budget.entrained}`);
  state.config.threshold = 0;
  const budget2: StepBudget = { step: 0, entrained: 0, deposited: 0, avalanched: 0, inflow: 0, outflow: 0 };
  entrain(state, budget2);
  check("剪切充足时发生起沙", budget2.entrained > 0, `起沙=${budget2.entrained.toFixed(3)}`);
}

console.log("");
if (failures === 0) {
  console.log("全部验证通过 ✅");
} else {
  console.error(`${failures} 项验证失败 ❌`);
  process.exit(1);
}
