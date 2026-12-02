import type {
  DeponderDefaultRubberHandle,
  DeponderDragOptions,
  DeponderHandle,
  DeponderInsetMode,
  DeponderPlanetOptions,
  DeponderPresetName,
  DeponderRootController,
  DeponderRubberInsetsSpec,
  RubberPhysicsOptions,
} from "@cinpecan/deponder-dom";
import type { Locale } from "./i18n.js";

export type PlatformId = "kotlin" | "swift" | "web";
export type ThemeMode = "dark" | "light";
export type AccentName = "sky" | "violet" | "emerald";
export type WorldResettableParam = "airDamping" | "scale" | "rubberElasticity" | "insetGapDp";
export type PlanetResettableParam = "mass" | "repulsionRadiusDp" | "elasticity";

export interface PhysicsSettings {
  preset: DeponderPresetName;
  airDamping: number;
  scale: number;
  rubberElasticity: number;
  insetMode: DeponderInsetMode;
  insetGapDp: number;
  graphCount: 16 | 48;
}

export interface PlanetPhysicsState {
  mass: number;
  repulsionRadiusDp: number;
  elasticity: number;
  pinned: boolean;
}

export interface SelectedPlanetViewModel {
  readonly id: string;
  readonly displayName: string;
  readonly edgeCount: number;
  readonly physics: PlanetPhysicsState;
  readonly isDirty: boolean;
  readonly canDelete: boolean;
}

export type PlaygroundIntent =
  | { type: "setGraphCount"; count: 16 | 48 }
  | { type: "unfold" }
  | { type: "addNode" }
  | { type: "removeNode"; id: string }
  | { type: "resetScene" }
  | { type: "toggleTheme" }
  | { type: "systemThemeChanged"; theme: ThemeMode }
  | { type: "setAccent"; accent: AccentName }
  | { type: "toggleLocale" }
  | { type: "setTunerOpen"; open: boolean }
  | { type: "setXRay"; enabled: boolean }
  | { type: "selectNode"; id: string | null; openTunerIfDesktop?: boolean }
  | { type: "selectPreset"; preset: DeponderPresetName }
  | {
      type: "setPhysicsParam";
      key: "airDamping" | "scale" | "rubberElasticity" | "insetMode" | "insetGapDp";
      value: number | DeponderInsetMode;
    }
  | { type: "resetPhysicsParam"; param: WorldResettableParam }
  | { type: "resetPhysics" }
  | {
      type: "setPlanetParam";
      id: string;
      key: "mass" | "repulsionRadiusDp" | "elasticity" | "pinned";
      value: number | boolean;
    }
  | { type: "setPlanetRangeMode"; id: string; mode: "finite" | "infinite" }
  | { type: "resetPlanetParam"; id: string; param: PlanetResettableParam }
  | { type: "resetPlanet"; id: string }
  | { type: "nodeInteracted"; id: string };

export interface PlaygroundState {
  locale: Locale;
  theme: ThemeMode;
  accent: AccentName;
  physics: PhysicsSettings;
  selectedNodeId: string | null;
  tunerOpen: boolean;
  xrayEnabled: boolean;
  hintDismissed: boolean;
  lastInteractedNodeId: string | null;
  initialNodeCount: number;
}

export interface TunerViewModel {
  open: boolean;
  locale: Locale;
  accent: AccentName;
  physics: PhysicsSettings;
  isPhysicsDirty: boolean;
  nodeCount: number;
  edgeCount: number;
  selectedPlanet: SelectedPlanetViewModel | null;
}

export interface ActiveEdge {
  key: string;
  startId: string;
  endId: string;
  physics: RubberPhysicsOptions;
  insets: DeponderRubberInsetsSpec;
  defaultHandle: DeponderDefaultRubberHandle;
  el: HTMLElement;
}

export interface ActiveNode {
  id: string;
  displayName: string;
  el: HTMLElement;
  planetHandle: DeponderHandle<DeponderPlanetOptions>;
  dragHandle: DeponderHandle<DeponderDragOptions>;
  defaultPhysics: PlanetPhysicsState;
  physics: PlanetPhysicsState;
  lastFiniteRepulsionDp: number;
}

export interface PlaygroundRuntime {
  readonly controller: DeponderRootController;
  readonly nodes: Map<string, ActiveNode>;
  readonly edges: Map<string, ActiveEdge>;
  readonly settings: PhysicsSettings;
  readonly selectedNodeId: string | null;
  addEdge(startId: string, endId: string): boolean;
  dispatch(intent: PlaygroundIntent): void;
}
