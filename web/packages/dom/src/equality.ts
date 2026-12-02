import type {
  DeponderRubberInsetsSpec,
  ResolvedPlanetPhysics,
  ResolvedRootPhysics,
  ResolvedRubberPhysics,
} from "@cinpecan/deponder-core";

export function rootPhysicsEqual(a: ResolvedRootPhysics, b: ResolvedRootPhysics): boolean {
  return (
    a.initScale === b.initScale &&
    a.maxScale === b.maxScale &&
    a.minScale === b.minScale &&
    a.airDamping === b.airDamping &&
    a.wallRepulsionDp === b.wallRepulsionDp &&
    a.wallElasticityStart === b.wallElasticityStart &&
    a.wallElasticityTop === b.wallElasticityTop &&
    a.wallElasticityEnd === b.wallElasticityEnd &&
    a.wallElasticityBottom === b.wallElasticityBottom
  );
}

export function planetPhysicsEqual(a: ResolvedPlanetPhysics, b: ResolvedPlanetPhysics): boolean {
  return (
    a.mass === b.mass &&
    a.repulsionRadiusDp === b.repulsionRadiusDp &&
    a.elasticity === b.elasticity &&
    a.pinned === b.pinned
  );
}

export function rubberPhysicsEqual(a: ResolvedRubberPhysics, b: ResolvedRubberPhysics): boolean {
  return (
    a.elasticity === b.elasticity &&
    a.naturalLengthDp === b.naturalLengthDp &&
    a.contentPaddingDp === b.contentPaddingDp &&
    a.minLengthDp === b.minLengthDp &&
    a.maxLengthDp === b.maxLengthDp
  );
}

export function insetsEqual(a: DeponderRubberInsetsSpec, b: DeponderRubberInsetsSpec): boolean {
  return (
    a.start.mode === b.start.mode &&
    a.start.valueDp === b.start.valueDp &&
    a.end.mode === b.end.mode &&
    a.end.valueDp === b.end.valueDp
  );
}
