import type {
  DeponderArrowMode,
  DeponderPreset,
  DeponderPresetName,
  DeponderRubberInsetsSpec,
  DeponderWorld,
  PlanetPhysicsOptions,
  ResolvedRootPhysics,
  RootPhysicsOptions,
  RubberPhysicsOptions,
} from "@cinpecan/deponder-core";

export interface DeponderHandle<TOptions> {
  (): void;
  update(nextOptions: TOptions): void;
  destroy(): void;
}

export interface DeponderRootOptions {
  physics?: RootPhysicsOptions | DeponderPreset | DeponderPresetName;
  scale?: number;
  autoStart?: boolean;
  onWakeChange?: (isAwake: boolean) => void;
}

export interface DeponderPlanetOptions {
  id: string;
  physics?: PlanetPhysicsOptions;
}

export interface DeponderRubberOptions {
  startId: string;
  endId: string;
  physics?: RubberPhysicsOptions;
  insets?: DeponderRubberInsetsSpec;
  explicitNonStretchedWidth?: number;
  explicitAdaptiveContentWidth?: number;
  onPoseUpdate?: (slot: RubberVisualSlot) => void;
}

export interface DeponderStretchOptions {
  enabled?: boolean;
}

export interface DeponderDragOptions {
  enabled?: boolean;
  planetId?: string;
  bringToFrontOnPress?: boolean;
  touchSlop?: number;
}

export interface DeponderRubberStyleOptions {
  lineColor?: string;
  lineThickness?: number;
  arrowSize?: number;
  labelColor?: string;
  labelTextSize?: number;
  labelBackgroundColor?: string;
}

export interface DeponderDefaultRubberOptions {
  startId: string;
  endId: string;
  label?: string;
  arrowMode?: DeponderArrowMode;
  physics?: RubberPhysicsOptions;
  insets?: DeponderRubberInsetsSpec;
  style?: DeponderRubberStyleOptions;
  mountTarget?: HTMLElement;
}

export interface RubberVisualSlot {
  visible: boolean;
  centerX: number;
  centerY: number;
  spanLength: number;
  rotationDeg: number;
  effectiveScale: number;
  poseScale: number;
  measuredWidth: number;
}

export interface DeponderDefaultRubberHandle extends DeponderHandle<Omit<DeponderDefaultRubberOptions, "mountTarget">> {
  readonly element: HTMLElement;
}

export interface DeponderRootController {
  readonly element: HTMLElement;
  readonly world: DeponderWorld;
  readonly physics: ResolvedRootPhysics;
  readonly scale: number;
  readonly isAwake: boolean;

  planet(el: HTMLElement, options: DeponderPlanetOptions): DeponderHandle<DeponderPlanetOptions>;
  rubber(el: HTMLElement, options: DeponderRubberOptions): DeponderHandle<DeponderRubberOptions>;
  stretch(el: HTMLElement, options?: DeponderStretchOptions): DeponderHandle<DeponderStretchOptions>;
  drag(el: HTMLElement, options?: DeponderDragOptions): DeponderHandle<DeponderDragOptions>;
  defaultRubber(options: DeponderDefaultRubberOptions): DeponderDefaultRubberHandle;

  updatePhysics(physics: RootPhysicsOptions | DeponderPreset | DeponderPresetName): void;
  setScale(scale: number): void;
  submitRubberElasticity(elasticity: number): void;
  setPinned(id: string, pinned: boolean): void;
  setPressed(id: string, pressed: boolean): void;
  moveTo(id: string, x: number, y: number): void;
  dragBy(id: string, dx: number, dy: number): void;
  bringToFront(id: string): void;
  zOrder(id: string): number;
  unfold(): void;
  stepFrame(dtSeconds: number): boolean;
  syncLayout(): void;

  getPlanetIdForElement(el: Element): string | null;
  getRubberTokenForElement(el: Element): symbol | null;
  destroy(): void;
}
