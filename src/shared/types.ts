/**
 * 风成沙丘沙盘的共享数据结构。
 *
 * 质量单位是“格元沙量”（相对单位）：sand / air / tracer 同量纲，
 * bed 是不可侵蚀的基底高程，sand 是其上可被吹蚀、可耗尽的表层沙。
 */

export type Field = Float32Array;

/** 物源标签：初始上/中/下游 + 风从界外带入，用于“沙从哪来”的溯源。 */
export const LABELS = ["upwind", "midfield", "downwind", "inflow"] as const;
export type Label = (typeof LABELS)[number];
export const LABEL_COUNT = LABELS.length;

/** 每个质量单元（表层沙 / 空中沙）都带一份按物源拆分的台账。 */
export type MassField = {
  total: Field;
  /** 长度 n * LABEL_COUNT，第 i 格第 k 种物源存在 tracer[i * LABEL_COUNT + k]。 */
  tracer: Field;
};

export type WindMode = "steady" | "alternate";

export type WindConfig = {
  /** 基准风速（相对单位）。 */
  strength: number;
  /** 恒定风向（格元 x 方向：+1 向东，-1 向西）。 */
  direction: 1 | -1;
  mode: WindMode;
  /** 交替模式：每 period 步反转一次风向。 */
  period: number;
  /** 每步从上风边界进入的空中沙通量；0 表示封闭沙量实验。 */
  inflow: number;
  /** 起沙剪切阈值，低于它不发生风蚀。 */
  threshold: number;
};

/** 每一步的收支台账（整个沙盘或圈定区域各一份）。 */
export type StepBudget = {
  step: number;
  /** 本步被风蚀起飞的沙。 */
  entrained: number;
  /** 本步空中沙落回地表的沙。 */
  deposited: number;
  /** 本步背风面滑塌搬运的沙。 */
  avalanched: number;
  /** 本步从上风边界进入的沙。 */
  inflow: number;
  /** 本步从下风边界流出沙盘的沙（空中尚未落地即出界）。 */
  outflow: number;
  /** 区域专用：本步跨过区域边界的净输入（入为正）。 */
  regionNet?: number;
};

export type RidgeRegion = {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
};

export type CrestPoint = { x: number; y: number; h: number };

export type DuneState = {
  size: number;
  /** 不可侵蚀基底（可由塑形工具改造）。 */
  bed: Field;
  /** 可耗尽的可蚀表层沙。 */
  sand: MassField;
  /** 空中跃移沙（本步起跳、本步或后续步落地）。 */
  air: MassField;
  /** 每格风速大小。 */
  windSpeed: Field;
  /** 每格风向分量（+1/-1/0）。 */
  windDir: Int8Array;
  /** 每格背风庇护系数 0..1（越小越隐蔽）。 */
  shelter: Field;
  /** 最近一步的落沙记录，用于画跃移颗粒。 */
  hops: HopView[];
  time: number;
  step: number;
  config: WindConfig;
  /** 累计外流沙量。 */
  outTotal: number;
  /** 累计入流沙量。 */
  inTotal: number;
};

/** 轻量跃移颗粒视图，仅用于渲染，不参与质量守恒。 */
export type HopView = {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** 抛物线轨迹进度 0..1，渲染时按步推进。 */
  progress: number;
  /** 本颗粒携带的相对沙量（决定点大小）。 */
  load: number;
};

export type DuneFrame = {
  time: number;
  step: number;
  bed: Field;
  sand: MassField;
  air: MassField;
  windSpeed: Field;
  windDir: Int8Array;
  shelter: Field;
  hops: HopView[];
  outTotal: number;
  inTotal: number;
};

export type DuneExperiment = {
  name: string;
  initial: DuneState;
  frames: DuneFrame[];
  config: WindConfig;
};

export type Brush = "raise" | "lower" | "addSand" | "removeSand";

export type ViewLayer = "terrain" | "sand" | "air" | "wind" | "source";
