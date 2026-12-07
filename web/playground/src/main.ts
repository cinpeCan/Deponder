import {
  DeponderPresets,
  DeponderDefaults,
  deponderRoot,
  encodeEdgeKey,
  type DeponderPresetName,
  type DeponderRootController,
  type RubberPhysicsOptions,
} from "@cinpecan/deponder-dom";
import { detectLocale, t, type I18nKey, type Locale } from "./i18n.js";
import {
  buildInsetSpec,
  createGraphPlanetNode,
  getDefaultElasticityForPreset,
  getDefaultSettings,
  getGraphEdgePhysics,
  getSpawnDefaultPhysics,
  isPlanetPhysicsEqual,
  mountGraphScene,
  resolveBaselinePlanetPhysics,
  syncGraphResponsiveDefaults,
  syncNodeVisualClasses,
} from "./scenes.js";
import { LivePhysicsTuner } from "./tuner.js";
import type {
  AccentName,
  ActiveEdge,
  ActiveNode,
  PlaygroundIntent,
  PlaygroundRuntime,
  PlaygroundState,
  SelectedPlanetViewModel,
  ThemeMode,
} from "./types.js";
import { BlueprintXRay } from "./xray.js";

const STORAGE_THEME = "deponder.playground.theme";
const STORAGE_ACCENT = "deponder.playground.accent";
const STORAGE_LOCALE = "deponder.playground.locale";

function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage errors in restricted browsing contexts.
  }
}

function resolveInitialTheme(): ThemeMode {
  const saved = readStorage(STORAGE_THEME);
  if (saved === "light" || saved === "dark") return saved;
  if (typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: light)").matches) {
    return "light";
  }
  return "dark";
}

function resolveInitialAccent(): AccentName {
  const saved = readStorage(STORAGE_ACCENT);
  if (saved === "sky" || saved === "violet" || saved === "emerald") return saved;
  return "sky";
}

function resolveInitialLocale(): Locale {
  const saved = readStorage(STORAGE_LOCALE);
  if (saved === "en" || saved === "zh") return saved;
  return detectLocale();
}

const state: PlaygroundState = {
  locale: resolveInitialLocale(),
  theme: resolveInitialTheme(),
  accent: resolveInitialAccent(),
  physics: getDefaultSettings(16),
  selectedNodeId: null,
  tunerOpen: false,
  xrayEnabled: false,
  hintDismissed: false,
  lastInteractedNodeId: null,
  initialNodeCount: 0,
};

const appEl = document.getElementById("app")!;
const stageEl = document.getElementById("stage")!;
const xraySvg = document.getElementById("xray-layer") as unknown as SVGSVGElement;
const sleepPill = document.getElementById("sleep-pill")!;
const sleepText = document.getElementById("sleep-text")!;
const toastEl = document.getElementById("toast")!;
const firstHintEl = document.getElementById("first-hint")!;
const btnTheme = document.getElementById("btn-theme") as HTMLButtonElement;
const btnTuner = document.getElementById("btn-tuner") as HTMLButtonElement;
const tunerNodeChip = document.getElementById("tuner-node-chip")!;
const btnLang = document.getElementById("btn-lang") as HTMLButtonElement;
const dockGraphBtns = document.querySelectorAll<HTMLButtonElement>("#dock-graph-scale [data-graph-count]");
const btnUnfold = document.getElementById("btn-unfold") as HTMLButtonElement;
const btnXRay = document.getElementById("btn-xray") as HTMLButtonElement;
const btnResetScene = document.getElementById("btn-reset-scene") as HTMLButtonElement;
const dockDividerReset = document.getElementById("dock-divider-reset")!;

let activeController: DeponderRootController | null = null;
const activeNodes = new Map<string, ActiveNode>();
const activeEdges = new Map<string, ActiveEdge>();
let sceneEdgePhysics: RubberPhysicsOptions = {
  elasticity: state.physics.rubberElasticity,
  minLengthDp: 125,
};
let spawnSeq = 1;
let toastTimer: number | null = null;
let lastRenderedTheme: ThemeMode | null = null;
let lastRenderedAccent: AccentName | null = null;
let lastRenderedLocale: Locale | null = null;

let cachedLineColor = "";

function refreshThemeLineColor(): void {
  const styles = getComputedStyle(document.documentElement);
  cachedLineColor = styles.getPropertyValue("--line-color").trim() || "#5b6982";
}

function readThemeLineColor(): string {
  if (!cachedLineColor) refreshThemeLineColor();
  return cachedLineColor;
}

function showToast(msg: string): void {
  toastEl.textContent = msg;
  toastEl.classList.add("visible");
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastEl.classList.remove("visible");
  }, 2100);
}

function countNodeEdges(id: string): number {
  let n = 0;
  for (const edge of activeEdges.values()) {
    if (edge.startId === id || edge.endId === id) n += 1;
  }
  return n;
}

function isNodeDirty(node: ActiveNode): boolean {
  const baseline = resolveBaselinePlanetPhysics(node.defaultPhysics, state.physics.preset);
  return !isPlanetPhysicsEqual(node.physics, baseline);
}

function isSceneDirty(): boolean {
  if (activeNodes.size !== state.initialNodeCount) return true;
  for (const node of activeNodes.values()) {
    if (isNodeDirty(node)) return true;
  }
  return false;
}

function isWorldPhysicsDirty(): boolean {
  const s = state.physics;
  const d = getDefaultSettings(s.graphCount);
  return (
    s.preset !== d.preset ||
    Math.abs(s.airDamping - d.airDamping) > 0.005 ||
    Math.abs(s.scale - d.scale) > 0.005 ||
    Math.abs(s.rubberElasticity - d.rubberElasticity) > 0.005 ||
    s.insetMode !== d.insetMode ||
    (s.insetMode !== "none" && s.insetGapDp !== d.insetGapDp)
  );
}

function resolveWallRepulsionDp(presetWallDp: number): number {
  if (presetWallDp < 0) return presetWallDp;
  return (stageEl.clientWidth || window.innerWidth) < 640
    ? Math.min(presetWallDp, 44)
    : presetWallDp;
}

function resolveDefaultAnchorId(): string | null {
  if (activeNodes.has("hub")) return "hub";
  if (activeNodes.has("n0")) return "n0";
  const first = activeNodes.keys().next();
  return first.done ? null : first.value;
}

function applyPlanetPhysics(node: ActiveNode): void {
  syncNodeVisualClasses(node, state.selectedNodeId, state.physics.preset);
  node.planetHandle.update({
    id: node.id,
    physics: node.physics,
  });
}

function resetNodeToPreset(node: ActiveNode, preset: DeponderPresetName): void {
  node.physics = resolveBaselinePlanetPhysics(node.defaultPhysics, preset);
  node.lastFiniteRepulsionDp = node.defaultPhysics.repulsionRadiusDp;
  applyPlanetPhysics(node);
}

function buildSelectedPlanetViewModel(): SelectedPlanetViewModel | null {
  if (!state.selectedNodeId) return null;
  const node = activeNodes.get(state.selectedNodeId);
  if (!node) return null;
  return {
    id: node.id,
    displayName: node.displayName,
    edgeCount: countNodeEdges(node.id),
    physics: { ...node.physics },
    isDirty: isNodeDirty(node),
    canDelete: activeNodes.size > 1,
  };
}

let currentRuntime: PlaygroundRuntime | null = null;
const xray = new BlueprintXRay(xraySvg, () => currentRuntime);
const tuner = new LivePhysicsTuner((intent) => dispatch(intent), showToast);

function syncAllEdges(): void {
  const lineColor = readThemeLineColor();
  const nextInsets = buildInsetSpec(state.physics.insetMode, state.physics.insetGapDp);
  const isDense = state.physics.graphCount === 48;

  for (const edge of activeEdges.values()) {
    edge.insets = nextInsets;
    edge.physics = { ...edge.physics, elasticity: state.physics.rubberElasticity };
    edge.defaultHandle.update({
      startId: edge.startId,
      endId: edge.endId,
      label: "",
      arrowMode: isDense ? "none" : "end",
      physics: edge.physics,
      insets: nextInsets,
      style: {
        lineColor,
        lineThickness: isDense ? 1.4 : undefined,
      },
    });
  }
}

function applyRootPhysics(): void {
  if (!activeController) return;
  const presetSpec = DeponderPresets[state.physics.preset];
  activeController.updatePhysics({
    ...presetSpec,
    airDamping: state.physics.airDamping,
    wallRepulsionDp: resolveWallRepulsionDp(presetSpec.wallRepulsionDp),
  });
}

function renderSleepBadge(): void {
  const isAwake = activeController?.isAwake ?? false;
  sleepPill.classList.toggle("awake", isAwake);
  const label = t(state.locale, isAwake ? "simulating" : "sleepIdle");
  sleepText.textContent = label;
  sleepPill.title = label;
}

function renderView(highlightCodeDiff = false): void {
  const themeChanged = lastRenderedTheme !== state.theme || lastRenderedAccent !== state.accent;
  if (themeChanged) {
    lastRenderedTheme = state.theme;
    lastRenderedAccent = state.accent;
    document.documentElement.setAttribute("data-theme", state.theme);
    document.documentElement.setAttribute("data-accent", state.accent);
    btnTheme.setAttribute("aria-pressed", String(state.theme === "light"));
    requestAnimationFrame(() => {
      refreshThemeLineColor();
      syncAllEdges();
    });
  }

  if (lastRenderedLocale !== state.locale) {
    lastRenderedLocale = state.locale;
    document.documentElement.lang = state.locale === "zh" ? "zh-CN" : "en";
    btnLang.textContent = state.locale === "zh" ? "EN" : "中文";
    document.querySelectorAll<HTMLElement>("[data-i18n]").forEach((el) => {
      el.textContent = t(state.locale, el.dataset.i18n as I18nKey);
    });
  }

  const themeTip = t(state.locale, state.theme === "dark" ? "themeToLight" : "themeToDark");
  btnTheme.title = themeTip;
  btnTheme.setAttribute("aria-label", themeTip);
  btnTuner.title = t(state.locale, "tuner");
  btnLang.title = t(state.locale, "langSwitchTip");
  const resetLabel = t(state.locale, "resetScene");
  btnResetScene.title = resetLabel;
  btnResetScene.setAttribute("aria-label", resetLabel);

  appEl.classList.toggle("tuner-open", state.tunerOpen);
  firstHintEl.classList.toggle("dismissed", state.hintDismissed);

  const selectedPlanet = buildSelectedPlanetViewModel();
  const showNodeChip = Boolean(selectedPlanet && !state.tunerOpen);
  tunerNodeChip.hidden = !showNodeChip;
  tunerNodeChip.textContent = showNodeChip && selectedPlanet ? selectedPlanet.displayName : "";
  btnTuner.classList.toggle("has-selection", showNodeChip);

  dockGraphBtns.forEach((btn) => {
    btn.classList.toggle("active", Number(btn.dataset.graphCount) === state.physics.graphCount);
  });

  btnXRay.classList.toggle("active", state.xrayEnabled);
  btnXRay.setAttribute("aria-pressed", String(state.xrayEnabled));
  btnXRay.title = t(state.locale, "xrayTip");

  const dirty = isSceneDirty();
  btnResetScene.hidden = !dirty;
  dockDividerReset.hidden = !dirty;

  renderSleepBadge();

  tuner.render(
    {
      open: state.tunerOpen,
      locale: state.locale,
      accent: state.accent,
      physics: state.physics,
      isPhysicsDirty: isWorldPhysicsDirty(),
      nodeCount: activeNodes.size,
      edgeCount: activeEdges.size,
      selectedPlanet,
    },
    highlightCodeDiff,
  );
}

function createRuntime(ctrl: DeponderRootController): PlaygroundRuntime {
  return {
    controller: ctrl,
    nodes: activeNodes,
    edges: activeEdges,
    settings: state.physics,
    get selectedNodeId(): string | null {
      return state.selectedNodeId;
    },
    addEdge(startId: string, endId: string): boolean {
      if (startId === endId) return false;
      if (!activeNodes.has(startId) || !activeNodes.has(endId)) return false;
      const key = encodeEdgeKey(startId, endId);
      if (activeEdges.has(key)) return false;

      const insets = buildInsetSpec(state.physics.insetMode, state.physics.insetGapDp);
      const isDense = state.physics.graphCount === 48;
      const physics: RubberPhysicsOptions = {
        ...sceneEdgePhysics,
        elasticity: state.physics.rubberElasticity,
      };
      const handle = ctrl.defaultRubber({
        startId,
        endId,
        label: "",
        arrowMode: isDense ? "none" : "end",
        physics,
        insets,
        style: {
          lineColor: readThemeLineColor(),
          lineThickness: isDense ? 1.4 : undefined,
        },
      });
      activeEdges.set(key, {
        key,
        startId,
        endId,
        physics,
        insets,
        defaultHandle: handle,
        el: handle.element,
      });
      return true;
    },
    dispatch,
  };
}

function clearStage(): void {
  xray.setSelectedNode(null);
  xraySvg.replaceChildren();

  for (const edge of activeEdges.values()) {
    edge.defaultHandle.destroy();
    edge.el.remove();
  }
  activeEdges.clear();

  for (const node of activeNodes.values()) {
    node.dragHandle.destroy();
    node.planetHandle.destroy();
    node.el.remove();
  }
  activeNodes.clear();

  activeController?.destroy();
  activeController = null;
  currentRuntime = null;
}

function loadGraph(count: 16 | 48): void {
  clearStage();
  state.physics.graphCount = count;
  state.selectedNodeId = null;
  state.lastInteractedNodeId = null;
  spawnSeq = 1;

  const presetSpec = DeponderPresets[state.physics.preset];
  const ctrl = deponderRoot(stageEl, {
    physics: {
      ...presetSpec,
      airDamping: state.physics.airDamping,
      wallRepulsionDp: resolveWallRepulsionDp(presetSpec.wallRepulsionDp),
    },
    scale: state.physics.scale,
    onWakeChange(isAwake) {
      renderSleepBadge();
      xray.onWakeChange(isAwake);
    },
  });
  activeController = ctrl;
  const rt = createRuntime(ctrl);
  currentRuntime = rt;
  sceneEdgePhysics = getGraphEdgePhysics(rt);

  mountGraphScene(rt);
  state.initialNodeCount = activeNodes.size;

  renderView(false);
  xray.render();
}

function syncElasticitySideEffects(): void {
  for (const edge of activeEdges.values()) {
    edge.physics = { ...edge.physics, elasticity: state.physics.rubberElasticity };
  }
  sceneEdgePhysics = { ...sceneEdgePhysics, elasticity: state.physics.rubberElasticity };
  activeController?.submitRubberElasticity(state.physics.rubberElasticity);
}

function dispatch(intent: PlaygroundIntent): void {
  switch (intent.type) {
    case "setGraphCount":
      if (intent.count === state.physics.graphCount) return;
      loadGraph(intent.count);
      return;

    case "unfold":
      activeController?.unfold();
      renderView(false);
      showToast(t(state.locale, "unfoldedToast"));
      return;

    case "addNode": {
      if (!currentRuntime || !activeController) return;
      const anchor =
        state.selectedNodeId && activeNodes.has(state.selectedNodeId)
          ? state.selectedNodeId
          : state.lastInteractedNodeId && activeNodes.has(state.lastInteractedNodeId)
            ? state.lastInteractedNodeId
            : resolveDefaultAnchorId();
      const w = activeController.world.viewportWidthPx || stageEl.clientWidth;
      const h = activeController.world.viewportHeightPx || stageEl.clientHeight;
      const anchorState = anchor ? activeController.world.getPlanetState(anchor) : null;
      const cx = anchorState ? anchorState.x : w * 0.5;
      const cy = anchorState ? anchorState.y : h * 0.5;
      const angle = Math.random() * Math.PI * 2;
      const pad = 44;
      const spawnX = Math.max(pad, Math.min(w - pad, cx + Math.cos(angle) * 75));
      const spawnY = Math.max(pad, Math.min(h - pad, cy + Math.sin(angle) * 75));

      const seq = spawnSeq;
      spawnSeq += 1;
      const isDense = state.physics.graphCount === 48;
      const id = isDense ? `n+${seq}` : `node-${seq}`;
      const displayName = isDense ? `+${seq}` : id;
      const node = createGraphPlanetNode(currentRuntime, {
        id,
        displayName,
        variant: isDense ? "swarm-dot" : "compact-pill",
        defaultPhysics: getSpawnDefaultPhysics(currentRuntime),
      });
      activeController.moveTo(node.id, spawnX, spawnY);
      if (anchor && activeNodes.has(anchor)) {
        currentRuntime.addEdge(anchor, node.id);
      }
      activeController.bringToFront(node.id);
      state.lastInteractedNodeId = node.id;
      renderView(false);
      xray.render();
      const anchorName = anchor ? activeNodes.get(anchor)?.displayName ?? anchor : null;
      showToast(
        anchorName
          ? `${t(state.locale, "connectedTo")} ${anchorName}`
          : t(state.locale, "nodeSpawned"),
      );
      return;
    }

    case "removeNode": {
      if (activeNodes.size <= 1) return;
      const node = activeNodes.get(intent.id);
      if (!node) return;
      for (const [edgeKey, edge] of Array.from(activeEdges.entries())) {
        if (edge.startId === intent.id || edge.endId === intent.id) {
          edge.defaultHandle.destroy();
          edge.el.remove();
          activeEdges.delete(edgeKey);
        }
      }
      node.dragHandle.destroy();
      node.planetHandle.destroy();
      node.el.remove();
      activeNodes.delete(intent.id);

      if (state.selectedNodeId === intent.id) {
        state.selectedNodeId = null;
        xray.setSelectedNode(null);
      }
      if (state.lastInteractedNodeId === intent.id) {
        state.lastInteractedNodeId = resolveDefaultAnchorId();
      }
      renderView(false);
      xray.render();
      showToast(t(state.locale, "nodeRemoved"));
      return;
    }

    case "resetScene":
      loadGraph(state.physics.graphCount);
      showToast(t(state.locale, "sceneResetToast"));
      return;

    case "toggleTheme":
      state.theme = state.theme === "dark" ? "light" : "dark";
      writeStorage(STORAGE_THEME, state.theme);
      renderView(false);
      return;

    case "systemThemeChanged":
      if (readStorage(STORAGE_THEME)) return;
      state.theme = intent.theme;
      renderView(false);
      return;

    case "setAccent":
      state.accent = intent.accent;
      writeStorage(STORAGE_ACCENT, state.accent);
      renderView(false);
      return;

    case "toggleLocale":
      state.locale = state.locale === "en" ? "zh" : "en";
      writeStorage(STORAGE_LOCALE, state.locale);
      renderView(false);
      return;

    case "setTunerOpen":
      if (state.tunerOpen === intent.open) return;
      state.tunerOpen = intent.open;
      if (intent.open) state.hintDismissed = true;
      renderView(false);
      return;

    case "setXRay":
      if (state.xrayEnabled === intent.enabled) return;
      state.xrayEnabled = intent.enabled;
      xray.setEnabled(intent.enabled);
      renderView(false);
      return;

    case "selectNode": {
      const nextId = intent.id && activeNodes.has(intent.id) ? intent.id : null;
      const shouldOpen = Boolean(nextId && intent.openTunerIfDesktop && window.innerWidth >= 1024);
      if (state.selectedNodeId === nextId && (!shouldOpen || state.tunerOpen)) return;
      state.selectedNodeId = nextId;
      if (nextId) {
        state.lastInteractedNodeId = nextId;
        state.hintDismissed = true;
        if (shouldOpen) state.tunerOpen = true;
      }
      for (const node of activeNodes.values()) {
        syncNodeVisualClasses(node, state.selectedNodeId, state.physics.preset);
      }
      xray.setSelectedNode(nextId);
      renderView(false);
      return;
    }

    case "selectPreset": {
      const p = DeponderPresets[intent.preset];
      state.physics.preset = intent.preset;
      state.physics.airDamping = p.airDamping;
      state.physics.rubberElasticity = getDefaultElasticityForPreset(intent.preset);
      applyRootPhysics();
      for (const node of activeNodes.values()) {
        resetNodeToPreset(node, intent.preset);
      }
      syncElasticitySideEffects();
      renderView(true);
      xray.render();
      return;
    }

    case "setPhysicsParam":
      switch (intent.key) {
        case "airDamping":
          state.physics.airDamping = intent.value as number;
          applyRootPhysics();
          break;
        case "scale":
          state.physics.scale = intent.value as number;
          activeController?.setScale(state.physics.scale);
          break;
        case "rubberElasticity":
          state.physics.rubberElasticity = intent.value as number;
          syncElasticitySideEffects();
          break;
        case "insetMode": {
          const mode = intent.value as PlaygroundState["physics"]["insetMode"];
          state.physics.insetMode = mode;
          if (mode === "fixed") {
            state.physics.insetGapDp = Math.max(1, state.physics.insetGapDp);
          } else if (mode === "contour") {
            state.physics.insetGapDp = Math.min(24, state.physics.insetGapDp);
          }
          syncAllEdges();
          break;
        }
        case "insetGapDp":
          state.physics.insetGapDp = intent.value as number;
          syncAllEdges();
          break;
      }
      renderView(true);
      xray.render();
      return;

    case "resetPhysicsParam": {
      const defaults = getDefaultSettings(state.physics.graphCount);
      switch (intent.param) {
        case "airDamping":
          state.physics.airDamping = DeponderPresets[state.physics.preset].airDamping;
          applyRootPhysics();
          break;
        case "scale":
          state.physics.scale = defaults.scale;
          activeController?.setScale(state.physics.scale);
          break;
        case "rubberElasticity":
          state.physics.rubberElasticity = getDefaultElasticityForPreset(state.physics.preset);
          syncElasticitySideEffects();
          break;
        case "insetGapDp":
          if (state.physics.insetMode === "none") return;
          state.physics.insetGapDp = defaults.insetGapDp;
          syncAllEdges();
          break;
      }
      renderView(true);
      xray.render();
      return;
    }

    case "resetPhysics": {
      const defaults = getDefaultSettings(state.physics.graphCount);
      const prevPreset = state.physics.preset;
      Object.assign(state.physics, defaults);
      applyRootPhysics();
      activeController?.setScale(state.physics.scale);
      if (prevPreset !== defaults.preset) {
        for (const node of activeNodes.values()) {
          const prevBase = resolveBaselinePlanetPhysics(node.defaultPhysics, prevPreset);
          const nextBase = resolveBaselinePlanetPhysics(node.defaultPhysics, defaults.preset);
          if (Math.abs(node.physics.mass - prevBase.mass) <= 0.01) node.physics.mass = nextBase.mass;
          if (Math.abs(node.physics.repulsionRadiusDp - prevBase.repulsionRadiusDp) <= 0.5) {
            node.physics.repulsionRadiusDp = nextBase.repulsionRadiusDp;
          }
          if (Math.abs(node.lastFiniteRepulsionDp - prevBase.repulsionRadiusDp) <= 0.5) {
            node.lastFiniteRepulsionDp = nextBase.repulsionRadiusDp;
          }
          if (Math.abs(node.physics.elasticity - prevBase.elasticity) <= 0.01) {
            node.physics.elasticity = nextBase.elasticity;
          }
          if (node.physics.pinned === prevBase.pinned) node.physics.pinned = nextBase.pinned;
          applyPlanetPhysics(node);
        }
      }
      syncAllEdges();
      syncElasticitySideEffects();
      renderView(true);
      xray.render();
      showToast(t(state.locale, "physicsResetToast"));
      return;
    }

    case "setPlanetParam": {
      const node = activeNodes.get(intent.id);
      if (!node) return;
      switch (intent.key) {
        case "mass":
          node.physics.mass = intent.value as number;
          break;
        case "repulsionRadiusDp": {
          const val = intent.value as number;
          node.physics.repulsionRadiusDp = val;
          if (val > 0) node.lastFiniteRepulsionDp = val;
          break;
        }
        case "elasticity":
          node.physics.elasticity = intent.value as number;
          break;
        case "pinned":
          node.physics.pinned = intent.value as boolean;
          break;
      }
      applyPlanetPhysics(node);
      renderView(true);
      xray.render();
      return;
    }

    case "setPlanetRangeMode": {
      const node = activeNodes.get(intent.id);
      if (!node) return;
      if (intent.mode === "infinite") {
        if (node.physics.repulsionRadiusDp > 0) {
          node.lastFiniteRepulsionDp = node.physics.repulsionRadiusDp;
        }
        node.physics.repulsionRadiusDp = DeponderDefaults.INFINITE_RANGE;
      } else {
        node.physics.repulsionRadiusDp =
          node.lastFiniteRepulsionDp > 0 ? node.lastFiniteRepulsionDp : node.defaultPhysics.repulsionRadiusDp;
      }
      applyPlanetPhysics(node);
      renderView(true);
      xray.render();
      return;
    }

    case "resetPlanetParam": {
      const node = activeNodes.get(intent.id);
      if (!node) return;
      const baseline = resolveBaselinePlanetPhysics(node.defaultPhysics, state.physics.preset);
      const tol = intent.param === "repulsionRadiusDp" ? 0.5 : 0.01;
      if (Math.abs(node.physics[intent.param] - baseline[intent.param]) <= tol) return;
      node.physics[intent.param] = baseline[intent.param];
      if (intent.param === "repulsionRadiusDp" && baseline.repulsionRadiusDp > 0) {
        node.lastFiniteRepulsionDp = baseline.repulsionRadiusDp;
      }
      applyPlanetPhysics(node);
      renderView(true);
      xray.render();
      return;
    }

    case "resetPlanet": {
      const node = activeNodes.get(intent.id);
      if (!node) return;
      resetNodeToPreset(node, state.physics.preset);
      renderView(true);
      xray.render();
      showToast(`${node.displayName} · ${t(state.locale, "planetResetToast")}`);
      return;
    }

    case "nodeInteracted":
      state.lastInteractedNodeId = intent.id;
      return;
  }
}

dockGraphBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    dispatch({
      type: "setGraphCount",
      count: Number(btn.dataset.graphCount) as 16 | 48,
    });
  });
});

stageEl.addEventListener("click", (e) => {
  if (state.selectedNodeId === null) return;
  if (!(e.target instanceof Element) || !e.target.closest(".planet-node")) {
    dispatch({ type: "selectNode", id: null });
  }
});

btnUnfold.addEventListener("click", () => dispatch({ type: "unfold" }));
btnXRay.addEventListener("click", () => dispatch({ type: "setXRay", enabled: !state.xrayEnabled }));
btnResetScene.addEventListener("click", () => dispatch({ type: "resetScene" }));
document.getElementById("btn-add-node")!.addEventListener("click", () => dispatch({ type: "addNode" }));
btnTheme.addEventListener("click", () => dispatch({ type: "toggleTheme" }));
btnLang.addEventListener("click", () => dispatch({ type: "toggleLocale" }));

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (state.selectedNodeId !== null) {
      dispatch({ type: "selectNode", id: null });
    } else if (state.tunerOpen) {
      dispatch({ type: "setTunerOpen", open: false });
    }
    return;
  }
  if ((e.key === "Delete" || e.key === "Backspace") && state.selectedNodeId !== null) {
    const target = e.target;
    if (
      target instanceof HTMLElement &&
      (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)
    ) {
      return;
    }
    e.preventDefault();
    dispatch({ type: "removeNode", id: state.selectedNodeId });
  }
});

if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
  window.matchMedia("(prefers-color-scheme: light)").addEventListener("change", (e) => {
    dispatch({ type: "systemThemeChanged", theme: e.matches ? "light" : "dark" });
  });
}

if (typeof ResizeObserver !== "undefined") {
  let prevStageW = stageEl.clientWidth;
  let prevStageH = stageEl.clientHeight;
  let lastNarrowWall = prevStageW < 640;

  const stageResize = new ResizeObserver(() => {
    const w = stageEl.clientWidth;
    const h = stageEl.clientHeight;
    if (Math.abs(w - prevStageW) < 2 && Math.abs(h - prevStageH) < 2) return;
    const dx = (w - prevStageW) * 0.5;
    const dy = (h - prevStageH) * 0.5;
    prevStageW = w;
    prevStageH = h;
    if (!activeController || !currentRuntime) return;

    const narrowWall = w < 640;
    if (narrowWall !== lastNarrowWall) {
      lastNarrowWall = narrowWall;
      applyRootPhysics();
      sceneEdgePhysics = getGraphEdgePhysics(currentRuntime);
      syncGraphResponsiveDefaults(currentRuntime);
      syncAllEdges();
    }

    for (const node of activeNodes.values()) {
      if (activeController.world.getPlanetState(node.id)?.isPressed) continue;
      activeController.dragBy(node.id, dx, dy);
    }
    xray.render();
  });
  stageResize.observe(stageEl);
}

loadGraph(state.physics.graphCount);
