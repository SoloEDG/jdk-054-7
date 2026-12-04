/** 风成沙模型的无量纲教学参数。 */

/** 休止角 34° 的正切：相邻格高差超过它就要滑塌。 */
export const REPOSE_SLOPE = Math.tan((34 * Math.PI) / 180);

/** 每一步滑塌松弛扫描次数（每次扫描把超陡坡面削回休止角附近）。 */
export const AVALANCHE_SWEEPS = 6;

/** 上游遮蔽包络线每向下游一格衰减的高程量。 */
export const SHIELD_DECAY = 0.14;

/** 背风庇护的高程尺度：低于包络线越多，风速折减越狠。 */
export const SHIELD_SCALE = 0.9;

/** 背风区最低保留风速比例（不会完全静风）。 */
export const WAKE_MIN = 0.22;

/** 窄缺口（横向低于两侧）的最大加速比例。 */
export const GAP_BOOST = 0.6;

/** 高程对风速的修正系数（高处风大）。 */
export const HEIGHT_COEF = 0.055;

/** 起沙通量系数：剪切超出阈值部分的转化率。 */
export const ENTRAIN_COEF = 0.3;

/** 单步最多吹走格内表层沙的比例（可耗沙量限速）。 */
export const ENTRAIN_CAP = 0.55;

/** 最短 / 最长跃移距离（格）。 */
export const HOP_MIN = 2;
export const HOP_MAX = 6;

/** 横向弥散：跃移颗粒偏向相邻横向风巷的比例。 */
export const LATERAL_SPREAD = 0.2;

/** 每步空中沙就地落回表层的比例，其余继续悬空等待下一步。 */
export const DEPOSITION_RATE = 0.85;

/** 渲染保留的跃移颗粒上限（不影响质量）。 */
export const MAX_HOP_VIEWS = 520;

/** 每步对应的虚拟时间（小时），仅用于显示。 */
export const DT_HOURS = 0.5;
