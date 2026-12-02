export {
  DeponderDefaults,
  DeponderPresets,
  DeponderRubberInsets,
  DeponderWorld,
  PLANET_SNAPSHOT_STRIDE,
  RUBBER_SNAPSHOT_STRIDE,
  encodeEdgeKey,
  planetPhysicsFromPreset,
  resolvePlanetPhysics,
  resolveRootPhysics,
  resolveRubberPhysics,
  rootPhysicsFromPreset,
  rubberPhysicsFromPreset,
  type DeponderArrowMode,
  type DeponderInsetMode,
  type DeponderPlanetState,
  type DeponderPreset,
  type DeponderPresetName,
  type DeponderRubberInsetsSpec,
  type DeponderRubberState,
  type PlanetPhysicsOptions,
  type ResolvedPlanetPhysics,
  type ResolvedRootPhysics,
  type ResolvedRubberPhysics,
  type RootPhysicsOptions,
  type RubberPhysicsOptions,
} from "@cinpecan/deponder-core";

export { createDefaultRubber } from "./default-rubber.js";
export { DeponderRootElement, registerDeponderElements } from "./elements.js";
export { DeponderRubberGeometryMath, DeponderStretchMath } from "./geometry.js";
export { deponderRoot } from "./root.js";
export type {
  DeponderDefaultRubberHandle,
  DeponderDefaultRubberOptions,
  DeponderDragOptions,
  DeponderHandle,
  DeponderPlanetOptions,
  DeponderRootController,
  DeponderRootOptions,
  DeponderRubberOptions,
  DeponderRubberStyleOptions,
  DeponderStretchOptions,
  RubberVisualSlot,
} from "./types.js";
