import {
  DeponderBridgeWorld,
  DeponderCoreDefaults,
  encodeEdgeKey,
  getPresetBalanced,
  getPresetCrisp,
  getPresetGalaxyInfinite,
  resolveRubberNaturalLengthPx,
  type DeponderPlanetState,
  type DeponderPresetData,
  type DeponderRubberState,
} from "../generated/deponder-core-bridge.mjs";

export type { DeponderPlanetState, DeponderPresetData, DeponderRubberState };

/**
 * Directional arrowhead rendering mode for built-in default rubber components.
 */
export type DeponderArrowMode = "none" | "end" | "start" | "both";

/**
 * Endpoint safe-area resolution mode for an individual rubber endpoint.
 */
export type DeponderInsetMode = "none" | "contour" | "fixed";

export interface DeponderRubberEndpointInset {
  readonly mode: DeponderInsetMode;
  readonly valueDp: number;
}

export interface DeponderRubberInsetsSpec {
  readonly start: DeponderRubberEndpointInset;
  readonly end: DeponderRubberEndpointInset;
}

const CORE_DEFAULTS = DeponderCoreDefaults.getInstance();

function toBridgeInsetMode(mode: DeponderInsetMode): number {
  switch (mode) {
    case "contour":
      return CORE_DEFAULTS.INSET_MODE_CONTOUR;
    case "fixed":
      return CORE_DEFAULTS.INSET_MODE_FIXED;
    default:
      return CORE_DEFAULTS.INSET_MODE_NONE;
  }
}

function requireFinite(name: string, value: number): void {
  if (!Number.isFinite(value)) {
    throw new RangeError(`${name} must be finite, but was ${value}`);
  }
}

export class DeponderRubberInsets implements DeponderRubberInsetsSpec {
  readonly start: DeponderRubberEndpointInset;
  readonly end: DeponderRubberEndpointInset;

  private constructor(
    start: DeponderRubberEndpointInset,
    end: DeponderRubberEndpointInset,
  ) {
    this.start = start;
    this.end = end;
  }

  get hasStartSafeArea(): boolean {
    return this.start.mode !== "none";
  }

  get hasEndSafeArea(): boolean {
    return this.end.mode !== "none";
  }

  withStartNone(): DeponderRubberInsets {
    return new DeponderRubberInsets({ mode: "none", valueDp: 0 }, this.end);
  }

  withEndNone(): DeponderRubberInsets {
    return new DeponderRubberInsets(this.start, { mode: "none", valueDp: 0 });
  }

  withStartContour(
    gapDp: number = CORE_DEFAULTS.RUBBER_DEFAULT_ENDPOINT_GAP_DP,
  ): DeponderRubberInsets {
    requireFinite("DeponderRubberInsets.gapDp", gapDp);
    return new DeponderRubberInsets({ mode: "contour", valueDp: gapDp }, this.end);
  }

  withEndContour(
    gapDp: number = CORE_DEFAULTS.RUBBER_DEFAULT_ENDPOINT_GAP_DP,
  ): DeponderRubberInsets {
    requireFinite("DeponderRubberInsets.gapDp", gapDp);
    return new DeponderRubberInsets(this.start, { mode: "contour", valueDp: gapDp });
  }

  withStartFixed(insetDp: number): DeponderRubberInsets {
    requireFinite("DeponderRubberInsets.insetDp", insetDp);
    if (insetDp < 0) {
      throw new RangeError(`DeponderRubberInsets.insetDp must be >= 0, got ${insetDp}`);
    }
    return new DeponderRubberInsets(
      insetDp === 0 ? { mode: "none", valueDp: 0 } : { mode: "fixed", valueDp: insetDp },
      this.end,
    );
  }

  withEndFixed(insetDp: number): DeponderRubberInsets {
    requireFinite("DeponderRubberInsets.insetDp", insetDp);
    if (insetDp < 0) {
      throw new RangeError(`DeponderRubberInsets.insetDp must be >= 0, got ${insetDp}`);
    }
    return new DeponderRubberInsets(
      this.start,
      insetDp === 0 ? { mode: "none", valueDp: 0 } : { mode: "fixed", valueDp: insetDp },
    );
  }

  static readonly Default = new DeponderRubberInsets(
    { mode: "contour", valueDp: CORE_DEFAULTS.RUBBER_DEFAULT_ENDPOINT_GAP_DP },
    { mode: "contour", valueDp: CORE_DEFAULTS.RUBBER_DEFAULT_ENDPOINT_GAP_DP },
  );

  static readonly None = new DeponderRubberInsets(
    { mode: "none", valueDp: 0 },
    { mode: "none", valueDp: 0 },
  );

  static default(): DeponderRubberInsets {
    return DeponderRubberInsets.Default;
  }

  static none(): DeponderRubberInsets {
    return DeponderRubberInsets.None;
  }

  static contour(
    startGapDp: number = CORE_DEFAULTS.RUBBER_DEFAULT_ENDPOINT_GAP_DP,
    endGapDp: number = startGapDp,
  ): DeponderRubberInsets {
    requireFinite("DeponderRubberInsets.startGapDp", startGapDp);
    requireFinite("DeponderRubberInsets.endGapDp", endGapDp);
    return new DeponderRubberInsets(
      { mode: "contour", valueDp: startGapDp },
      { mode: "contour", valueDp: endGapDp },
    );
  }

  static fixed(startDp: number, endDp: number = startDp): DeponderRubberInsets {
    requireFinite("DeponderRubberInsets.startDp", startDp);
    requireFinite("DeponderRubberInsets.endDp", endDp);
    if (startDp < 0 || endDp < 0) {
      throw new RangeError(
        `DeponderRubberInsets.fixed insets must be >= 0, got (${startDp}, ${endDp})`,
      );
    }
    if (startDp === 0 && endDp === 0) return DeponderRubberInsets.None;
    return new DeponderRubberInsets(
      startDp === 0 ? { mode: "none", valueDp: 0 } : { mode: "fixed", valueDp: startDp },
      endDp === 0 ? { mode: "none", valueDp: 0 } : { mode: "fixed", valueDp: endDp },
    );
  }

  static startOnly(
    gapDp: number = CORE_DEFAULTS.RUBBER_DEFAULT_ENDPOINT_GAP_DP,
  ): DeponderRubberInsets {
    requireFinite("DeponderRubberInsets.gapDp", gapDp);
    return new DeponderRubberInsets(
      { mode: "contour", valueDp: gapDp },
      { mode: "none", valueDp: 0 },
    );
  }

  static endOnly(
    gapDp: number = CORE_DEFAULTS.RUBBER_DEFAULT_ENDPOINT_GAP_DP,
  ): DeponderRubberInsets {
    requireFinite("DeponderRubberInsets.gapDp", gapDp);
    return new DeponderRubberInsets(
      { mode: "none", valueDp: 0 },
      { mode: "contour", valueDp: gapDp },
    );
  }
}

export interface DeponderPreset {
  readonly airDamping: number;
  readonly wallRepulsionDp: number;
  readonly planetRepulsionDp: number;
  readonly planetElasticity: number;
  readonly rubberNaturalLengthDp: number;
  readonly rubberElasticity: number;
}

export type DeponderPresetName = "balanced" | "crisp" | "galaxyInfinite";

export interface RootPhysicsOptions {
  initScale?: number;
  maxScale?: number;
  minScale?: number;
  airDamping?: number;
  wallRepulsionDp?: number;
  wallElasticityStart?: number;
  wallElasticityTop?: number;
  wallElasticityEnd?: number;
  wallElasticityBottom?: number;
}

export interface ResolvedRootPhysics {
  readonly initScale: number;
  readonly maxScale: number;
  readonly minScale: number;
  readonly airDamping: number;
  readonly wallRepulsionDp: number;
  readonly wallElasticityStart: number;
  readonly wallElasticityTop: number;
  readonly wallElasticityEnd: number;
  readonly wallElasticityBottom: number;
}

export interface PlanetPhysicsOptions {
  mass?: number;
  repulsionRadiusDp?: number;
  elasticity?: number;
  pinned?: boolean;
}

export interface ResolvedPlanetPhysics {
  readonly mass: number;
  readonly repulsionRadiusDp: number;
  readonly elasticity: number;
  readonly pinned: boolean;
}

export interface RubberPhysicsOptions {
  elasticity?: number;
  naturalLengthDp?: number;
  contentPaddingDp?: number;
  minLengthDp?: number;
  maxLengthDp?: number;
}

export interface ResolvedRubberPhysics {
  readonly elasticity: number;
  readonly naturalLengthDp: number;
  readonly contentPaddingDp: number;
  readonly minLengthDp: number;
  readonly maxLengthDp: number;
}

export const DeponderDefaults = {
  INFINITE_RANGE: CORE_DEFAULTS.INFINITE_RANGE,
  AUTO_LENGTH: CORE_DEFAULTS.AUTO_LENGTH,
  Root: {
    INIT_SCALE: CORE_DEFAULTS.ROOT_INIT_SCALE,
    MAX_SCALE: CORE_DEFAULTS.ROOT_MAX_SCALE,
    MIN_SCALE: CORE_DEFAULTS.ROOT_MIN_SCALE,
    AIR_DAMPING: CORE_DEFAULTS.ROOT_AIR_DAMPING,
    WALL_REPULSION_DP: CORE_DEFAULTS.ROOT_WALL_REPULSION_DP,
    WALL_ELASTICITY_START: CORE_DEFAULTS.ROOT_WALL_ELASTICITY_START,
    WALL_ELASTICITY_TOP: CORE_DEFAULTS.ROOT_WALL_ELASTICITY_TOP,
    WALL_ELASTICITY_END: CORE_DEFAULTS.ROOT_WALL_ELASTICITY_END,
    WALL_ELASTICITY_BOTTOM: CORE_DEFAULTS.ROOT_WALL_ELASTICITY_BOTTOM,
  },
  Planet: {
    MASS: CORE_DEFAULTS.PLANET_MASS,
    REPULSION_RADIUS_DP: CORE_DEFAULTS.PLANET_REPULSION_RADIUS_DP,
    ELASTICITY: CORE_DEFAULTS.PLANET_ELASTICITY,
    INFINITE_CHARGE_STRENGTH: CORE_DEFAULTS.PLANET_INFINITE_CHARGE_STRENGTH,
  },
  Rubber: {
    ELASTICITY: CORE_DEFAULTS.RUBBER_ELASTICITY,
    NATURAL_LENGTH_DP: CORE_DEFAULTS.RUBBER_NATURAL_LENGTH_DP,
    CONTENT_PADDING_DP: CORE_DEFAULTS.RUBBER_CONTENT_PADDING_DP,
    DEFAULT_ENDPOINT_GAP_DP: CORE_DEFAULTS.RUBBER_DEFAULT_ENDPOINT_GAP_DP,
    DEFAULT_THICKNESS_DP: CORE_DEFAULTS.RUBBER_DEFAULT_THICKNESS_DP,
    DEFAULT_ARROW_SIZE_DP: CORE_DEFAULTS.RUBBER_DEFAULT_ARROW_SIZE_DP,
    DEFAULT_LABEL_OFFSET_DP: CORE_DEFAULTS.RUBBER_DEFAULT_LABEL_OFFSET_DP,
    DEFAULT_LABEL_TEXT_SIZE_SP: CORE_DEFAULTS.RUBBER_DEFAULT_LABEL_TEXT_SIZE_SP,
  },
  Simulation: {
    MAX_DT_SECONDS: CORE_DEFAULTS.MAX_DT_SECONDS,
    MAX_SUBSTEP_DT_SECONDS: CORE_DEFAULTS.MAX_SUBSTEP_DT_SECONDS,
    MAX_SUBSTEPS: CORE_DEFAULTS.MAX_SUBSTEPS,
    REST_SPEED_PX_PER_SEC: CORE_DEFAULTS.REST_SPEED_PX_PER_SEC,
    REST_ACCEL_PX_PER_SEC_SQ: CORE_DEFAULTS.REST_ACCEL_PX_PER_SEC_SQ,
    SETTLE_DURATION_SECONDS: CORE_DEFAULTS.SETTLE_DURATION_SECONDS,
  },
} as const;

function toPreset(data: DeponderPresetData): DeponderPreset {
  return {
    airDamping: data.airDamping,
    wallRepulsionDp: data.wallRepulsionDp,
    planetRepulsionDp: data.planetRepulsionDp,
    planetElasticity: data.planetElasticity,
    rubberNaturalLengthDp: data.rubberNaturalLengthDp,
    rubberElasticity: data.rubberElasticity,
  };
}

export const DeponderPresets: Record<DeponderPresetName, DeponderPreset> = {
  balanced: toPreset(getPresetBalanced()),
  crisp: toPreset(getPresetCrisp()),
  galaxyInfinite: toPreset(getPresetGalaxyInfinite()),
};

export function resolveRootPhysics(
  input?: RootPhysicsOptions | DeponderPreset | DeponderPresetName,
): ResolvedRootPhysics {
  if (typeof input === "string") {
    return rootPhysicsFromPreset(DeponderPresets[input]);
  }
  const base =
    input && "planetRepulsionDp" in input
      ? rootPhysicsFromPreset(input)
      : {
          initScale: DeponderDefaults.Root.INIT_SCALE,
          maxScale: DeponderDefaults.Root.MAX_SCALE,
          minScale: DeponderDefaults.Root.MIN_SCALE,
          airDamping: DeponderDefaults.Root.AIR_DAMPING,
          wallRepulsionDp: DeponderDefaults.Root.WALL_REPULSION_DP,
          wallElasticityStart: DeponderDefaults.Root.WALL_ELASTICITY_START,
          wallElasticityTop: DeponderDefaults.Root.WALL_ELASTICITY_TOP,
          wallElasticityEnd: DeponderDefaults.Root.WALL_ELASTICITY_END,
          wallElasticityBottom: DeponderDefaults.Root.WALL_ELASTICITY_BOTTOM,
        };
  const opts = (input ?? {}) as RootPhysicsOptions;
  const rawMin = opts.minScale ?? base.minScale;
  const rawMax = opts.maxScale ?? base.maxScale;
  const minScale = Number.isFinite(rawMin) && rawMin > 0 ? rawMin : DeponderDefaults.Root.MIN_SCALE;
  const maxScale =
    Number.isFinite(rawMax) && rawMax >= minScale
      ? rawMax
      : Math.max(minScale, DeponderDefaults.Root.MAX_SCALE);
  const rawInit = opts.initScale ?? base.initScale;
  const initScale = Number.isFinite(rawInit)
    ? Math.min(maxScale, Math.max(minScale, rawInit))
    : Math.min(maxScale, Math.max(minScale, DeponderDefaults.Root.INIT_SCALE));
  const rawAir = opts.airDamping ?? base.airDamping;
  const airDamping = Number.isFinite(rawAir) && rawAir >= 0 ? rawAir : 0;
  const wallRepulsionDp = opts.wallRepulsionDp ?? base.wallRepulsionDp;
  requireFinite("RootPhysics.wallRepulsionDp", wallRepulsionDp);
  const wallElasticityStart = Math.max(0, opts.wallElasticityStart ?? base.wallElasticityStart);
  const wallElasticityTop = Math.max(0, opts.wallElasticityTop ?? base.wallElasticityTop);
  const wallElasticityEnd = Math.max(0, opts.wallElasticityEnd ?? base.wallElasticityEnd);
  const wallElasticityBottom = Math.max(0, opts.wallElasticityBottom ?? base.wallElasticityBottom);
  requireFinite("RootPhysics.wallElasticityStart", wallElasticityStart);
  requireFinite("RootPhysics.wallElasticityTop", wallElasticityTop);
  requireFinite("RootPhysics.wallElasticityEnd", wallElasticityEnd);
  requireFinite("RootPhysics.wallElasticityBottom", wallElasticityBottom);
  return {
    initScale,
    maxScale,
    minScale,
    airDamping,
    wallRepulsionDp,
    wallElasticityStart,
    wallElasticityTop,
    wallElasticityEnd,
    wallElasticityBottom,
  };
}

export function rootPhysicsFromPreset(preset: DeponderPreset): ResolvedRootPhysics {
  return {
    initScale: DeponderDefaults.Root.INIT_SCALE,
    maxScale: DeponderDefaults.Root.MAX_SCALE,
    minScale: DeponderDefaults.Root.MIN_SCALE,
    airDamping: preset.airDamping,
    wallRepulsionDp: preset.wallRepulsionDp,
    wallElasticityStart: DeponderDefaults.Root.WALL_ELASTICITY_START,
    wallElasticityTop: DeponderDefaults.Root.WALL_ELASTICITY_TOP,
    wallElasticityEnd: DeponderDefaults.Root.WALL_ELASTICITY_END,
    wallElasticityBottom: DeponderDefaults.Root.WALL_ELASTICITY_BOTTOM,
  };
}

export function resolvePlanetPhysics(
  input?: PlanetPhysicsOptions,
): ResolvedPlanetPhysics {
  const opts = input ?? {};
  return {
    mass: opts.mass ?? DeponderDefaults.Planet.MASS,
    repulsionRadiusDp: opts.repulsionRadiusDp ?? DeponderDefaults.Planet.REPULSION_RADIUS_DP,
    elasticity: opts.elasticity ?? DeponderDefaults.Planet.ELASTICITY,
    pinned: opts.pinned ?? false,
  };
}

export function planetPhysicsFromPreset(
  preset: DeponderPreset,
  pinned: boolean = false,
): ResolvedPlanetPhysics {
  return {
    mass: DeponderDefaults.Planet.MASS,
    repulsionRadiusDp: preset.planetRepulsionDp,
    elasticity: preset.planetElasticity,
    pinned,
  };
}

export function resolveRubberPhysics(
  input?: RubberPhysicsOptions,
): ResolvedRubberPhysics {
  const opts = input ?? {};
  const naturalLengthDp = opts.naturalLengthDp ?? DeponderDefaults.AUTO_LENGTH;
  const isAuto = naturalLengthDp < 0;
  return {
    elasticity: opts.elasticity ?? DeponderDefaults.Rubber.ELASTICITY,
    naturalLengthDp,
    contentPaddingDp:
      opts.contentPaddingDp ??
      (isAuto ? DeponderDefaults.Rubber.CONTENT_PADDING_DP : 0),
    minLengthDp:
      opts.minLengthDp ??
      (isAuto ? DeponderDefaults.Rubber.NATURAL_LENGTH_DP : Math.max(0, naturalLengthDp)),
    maxLengthDp:
      opts.maxLengthDp ??
      (isAuto ? DeponderDefaults.INFINITE_RANGE : Math.max(0, naturalLengthDp)),
  };
}

export function rubberPhysicsFromPreset(preset: DeponderPreset): ResolvedRubberPhysics {
  return {
    elasticity: preset.rubberElasticity,
    naturalLengthDp: DeponderDefaults.AUTO_LENGTH,
    contentPaddingDp: DeponderDefaults.Rubber.CONTENT_PADDING_DP,
    minLengthDp: preset.rubberNaturalLengthDp,
    maxLengthDp: DeponderDefaults.INFINITE_RANGE,
  };
}

export { encodeEdgeKey };

export const PLANET_SNAPSHOT_STRIDE = CORE_DEFAULTS.PLANET_SNAPSHOT_STRIDE;
export const RUBBER_SNAPSHOT_STRIDE = CORE_DEFAULTS.RUBBER_SNAPSHOT_STRIDE;

/**
 * Ergonomic TypeScript wrapper around the KMP JS(IR) `SimulationWorld` physics engine.
 */
export class DeponderWorld {
  private readonly bridge: DeponderBridgeWorld;
  readonly density: number;
  private currentScale: number;

  constructor(
    environment?: RootPhysicsOptions | DeponderPreset | DeponderPresetName,
    density: number = 1.0,
  ) {
    this.bridge = new DeponderBridgeWorld();
    this.density = Number.isFinite(density) && density > 0 ? density : 1.0;
    const resolved = resolveRootPhysics(environment);
    this.currentScale = Math.min(
      resolved.maxScale,
      Math.max(resolved.minScale, resolved.initScale),
    );
    this.updateEnvironment(resolved, false);
  }

  get viewportWidthPx(): number {
    return this.bridge.viewportWidthPx;
  }

  get viewportHeightPx(): number {
    return this.bridge.viewportHeightPx;
  }

  get planetCount(): number {
    return this.bridge.planetCount;
  }

  get rubberCount(): number {
    return this.bridge.rubberCount;
  }

  updateEnvironment(
    environment: RootPhysicsOptions | DeponderPreset | DeponderPresetName,
    reheatSimulation: boolean = true,
  ): void {
    const resolved = resolveRootPhysics(environment);
    this.currentScale = Math.min(resolved.maxScale, Math.max(resolved.minScale, this.currentScale));
    this.bridge.updateEnvironment(
      resolved.initScale,
      resolved.maxScale,
      resolved.minScale,
      resolved.airDamping,
      resolved.wallRepulsionDp,
      resolved.wallElasticityStart,
      resolved.wallElasticityTop,
      resolved.wallElasticityEnd,
      resolved.wallElasticityBottom,
      this.density,
      reheatSimulation,
    );
  }

  updateViewport(widthPx: number, heightPx: number): void {
    this.bridge.updateViewport(widthPx, heightPx);
  }

  upsertPlanet(
    id: string,
    initialX: number,
    initialY: number,
    physics?: PlanetPhysicsOptions,
    scale: number = this.currentScale,
  ): void {
    const resolved = resolvePlanetPhysics(physics);
    this.bridge.upsertPlanet(
      id,
      initialX,
      initialY,
      resolved.mass,
      resolved.repulsionRadiusDp,
      resolved.elasticity,
      resolved.pinned,
      this.density,
      scale,
    );
  }

  removePlanet(id: string, scale: number = this.currentScale): boolean {
    return this.bridge.removePlanet(id, scale);
  }

  setBodySize(
    id: string,
    widthPx: number,
    heightPx: number,
    scale: number = this.currentScale,
  ): void {
    this.bridge.setBodySize(id, widthPx, heightPx, scale);
  }

  setBodyPosition(
    id: string,
    x: number,
    y: number,
    scale: number = this.currentScale,
  ): void {
    this.bridge.setBodyPosition(id, x, y, scale);
  }

  offsetBodyPosition(
    id: string,
    dx: number,
    dy: number,
    scale: number = this.currentScale,
  ): void {
    this.bridge.offsetBodyPosition(id, dx, dy, scale);
  }

  setBodyPinned(id: string, pinned: boolean): void {
    this.bridge.setBodyPinned(id, pinned);
  }

  setBodyPressed(id: string, pressed: boolean): void {
    this.bridge.setBodyPressed(id, pressed);
  }

  upsertRubber(
    startId: string,
    endId: string,
    physics?: RubberPhysicsOptions,
    contentWidthPx: number = 0,
    scale: number = this.currentScale,
  ): void {
    const resolved = resolveRubberPhysics(physics);
    const naturalLengthPx = resolveRubberNaturalLengthPx(
      resolved.naturalLengthDp,
      resolved.contentPaddingDp,
      resolved.minLengthDp,
      resolved.maxLengthDp,
      contentWidthPx,
      this.density,
    );
    this.bridge.upsertRubber(startId, endId, resolved.elasticity, naturalLengthPx, scale);
  }

  removeRubber(
    startId: string,
    endId: string,
    scale: number = this.currentScale,
  ): boolean {
    return this.bridge.removeRubber(startId, endId, scale);
  }

  updateAllRubbersElasticity(elasticity: number): void {
    this.bridge.updateAllRubbersElasticity(elasticity);
  }

  refreshRubberPoses(scale: number = this.currentScale): void {
    this.currentScale = scale;
    this.bridge.refreshRubberPoses(scale);
  }

  unfold(): void {
    this.bridge.unfold();
  }

  stepSync(dtSeconds: number, scale: number = this.currentScale): boolean {
    this.currentScale = scale;
    return this.bridge.stepSync(dtSeconds, scale);
  }

  getPlanetIds(): string[] {
    return this.bridge.getPlanetIds();
  }

  getPlanetState(id: string): DeponderPlanetState | null {
    return this.bridge.getPlanetState(id) ?? null;
  }

  getRubberState(
    startId: string,
    endId: string,
    insets: DeponderRubberInsetsSpec = DeponderRubberInsets.Default,
  ): DeponderRubberState | null {
    return (
      this.bridge.getRubberState(
        startId,
        endId,
        toBridgeInsetMode(insets.start.mode),
        insets.start.valueDp,
        toBridgeInsetMode(insets.end.mode),
        insets.end.valueDp,
        this.density,
      ) ?? null
    );
  }

  /**
   * Zero-GC snapshot writer.
   * Layout per planet (stride = 7): [x, y, dx, dy, halfWidthPx, halfHeightPx, isPressed].
   */
  writePlanetTransforms(out: Float32Array): number {
    return this.bridge.writePlanetTransforms(out);
  }

  /**
   * Zero-GC rubber pose snapshot writer.
   * Layout (stride = 13):
   * [isActive, centerX, centerY, centerDistance, directionX, directionY,
   *  rotationDeg, scale, resolvedCenterX, resolvedCenterY, resolvedLength,
   *  resolvedStartInsetPx, resolvedEndInsetPx].
   */
  writeRubberPose(
    startId: string,
    endId: string,
    out: Float32Array,
    offset: number = 0,
    insets: DeponderRubberInsetsSpec = DeponderRubberInsets.Default,
  ): boolean {
    return this.bridge.writeRubberPose(
      startId,
      endId,
      toBridgeInsetMode(insets.start.mode),
      insets.start.valueDp,
      toBridgeInsetMode(insets.end.mode),
      insets.end.valueDp,
      this.density,
      out,
      offset,
    );
  }
}
