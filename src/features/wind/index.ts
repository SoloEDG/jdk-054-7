export { gapTerrain, flatTerrain, DEFAULT_WIND } from "./model/terrain";
export { sculpt } from "./model/sculpt";
export { currentDirection, recomputeWind } from "./model/wind";
export {
  stepDune,
  toFrame,
  fromFrame,
  regionMask,
  crestLine,
  crestSummary,
  regionSand,
  conservationResidual,
  tracerError,
} from "./model/engine";
export { entrain } from "./model/saltation";
export { avalanche } from "./model/avalanche";
export { REPOSE_SLOPE } from "./model/constants";
export type { StepResult } from "./model/engine";
