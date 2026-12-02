import {
  DeponderDefaults,
  DeponderPresets,
  DeponderRubberInsets,
  type DeponderPresetName,
  type DeponderRubberInsetsSpec,
  type RubberPhysicsOptions,
} from "@cinpecan/deponder-dom";
import type {
  ActiveNode,
  PhysicsSettings,
  PlanetPhysicsState,
  PlaygroundRuntime,
} from "./types.js";

export const GRAPH_DEFAULT_ELASTICITY = 12.0;

export function getDefaultElasticityForPreset(preset: DeponderPresetName): number {
  return preset === "balanced"
    ? GRAPH_DEFAULT_ELASTICITY
    : DeponderPresets[preset].rubberElasticity;
}

export function getDefaultSettings(graphCount: 16 | 48): PhysicsSettings {
  return {
    preset: "balanced",
    airDamping: DeponderPresets.balanced.airDamping,
    scale: 1.0,
    rubberElasticity: getDefaultElasticityForPreset("balanced"),
    insetMode: "contour",
    insetGapDp: 4,
    graphCount,
  };
}

export function resolveBaselinePlanetPhysics(
  defaultPhysics: PlanetPhysicsState,
  preset: DeponderPresetName,
): PlanetPhysicsState {
  const presetSpec = DeponderPresets[preset];
  return {
    mass: defaultPhysics.mass,
    repulsionRadiusDp:
      preset === "galaxyInfinite"
        ? DeponderDefaults.INFINITE_RANGE
        : defaultPhysics.repulsionRadiusDp,
    elasticity: presetSpec.planetElasticity,
    pinned: defaultPhysics.pinned,
  };
}

export function isPlanetPhysicsEqual(a: PlanetPhysicsState, b: PlanetPhysicsState): boolean {
  return (
    Math.abs(a.mass - b.mass) <= 0.01 &&
    Math.abs(a.repulsionRadiusDp - b.repulsionRadiusDp) <= 0.5 &&
    Math.abs(a.elasticity - b.elasticity) <= 0.01 &&
    a.pinned === b.pinned
  );
}

export function syncNodeVisualClasses(
  node: ActiveNode,
  selectedNodeId: string | null,
  preset: DeponderPresetName,
): void {
  const baseline = resolveBaselinePlanetPhysics(node.defaultPhysics, preset);
  node.el.classList.toggle("is-pinned", node.physics.pinned);
  node.el.classList.toggle("is-selected", selectedNodeId === node.id);
  node.el.classList.toggle("is-customized", !isPlanetPhysicsEqual(node.physics, baseline));
  node.el.classList.toggle("is-attracting", node.physics.elasticity < -0.01);
}

export function buildInsetSpec(
  mode: PhysicsSettings["insetMode"],
  gapDp: number,
): DeponderRubberInsetsSpec {
  if (mode === "none") return DeponderRubberInsets.None;
  if (mode === "fixed") return DeponderRubberInsets.fixed(Math.max(1, gapDp));
  return DeponderRubberInsets.contour(gapDp);
}

function viewportWidth(rt: PlaygroundRuntime): number {
  return rt.controller.world.viewportWidthPx || window.innerWidth || 1280;
}

function getGraphSpec(rt: PlaygroundRuntime): {
  hubRepDp: number;
  ringRepDp: number;
  leafRepDp: number;
  link16Dp: number;
  denseRepDp: number;
  denseLinkDp: number;
} {
  if (viewportWidth(rt) < 640) {
    return {
      hubRepDp: 78,
      ringRepDp: 66,
      leafRepDp: 62,
      link16Dp: 80,
      denseRepDp: 42,
      denseLinkDp: 52,
    };
  }
  return {
    hubRepDp: 102,
    ringRepDp: 88,
    leafRepDp: 80,
    link16Dp: 125,
    denseRepDp: 56,
    denseLinkDp: 78,
  };
}

export function getGraphEdgePhysics(rt: PlaygroundRuntime): RubberPhysicsOptions {
  const spec = getGraphSpec(rt);
  if (rt.settings.graphCount === 48) {
    return {
      elasticity: rt.settings.rubberElasticity,
      naturalLengthDp: spec.denseLinkDp,
    };
  }
  return {
    elasticity: rt.settings.rubberElasticity,
    minLengthDp: spec.link16Dp,
  };
}

export function getSpawnDefaultPhysics(rt: PlaygroundRuntime): PlanetPhysicsState {
  const spec = getGraphSpec(rt);
  return {
    mass: 1.2,
    repulsionRadiusDp: rt.settings.graphCount === 48 ? spec.denseRepDp : spec.leafRepDp,
    elasticity: DeponderPresets.balanced.planetElasticity,
    pinned: false,
  };
}

export function syncGraphResponsiveDefaults(rt: PlaygroundRuntime): void {
  const spec = getGraphSpec(rt);
  const isDense = rt.settings.graphCount === 48;

  for (const node of rt.nodes.values()) {
    const oldDefaultRepDp = node.defaultPhysics.repulsionRadiusDp;
    const nextDefaultRepDp = isDense
      ? spec.denseRepDp
      : node.id === "hub"
        ? spec.hubRepDp
        : node.id.startsWith("c")
          ? spec.ringRepDp
          : spec.leafRepDp;

    node.defaultPhysics.repulsionRadiusDp = nextDefaultRepDp;
    if (Math.abs(node.lastFiniteRepulsionDp - oldDefaultRepDp) <= 0.5) {
      node.lastFiniteRepulsionDp = nextDefaultRepDp;
    }
    if (Math.abs(node.physics.repulsionRadiusDp - oldDefaultRepDp) <= 0.5) {
      node.physics.repulsionRadiusDp = nextDefaultRepDp;
      node.planetHandle.update({ id: node.id, physics: node.physics });
    }
    syncNodeVisualClasses(node, rt.selectedNodeId, rt.settings.preset);
  }

  for (const edge of rt.edges.values()) {
    edge.physics = isDense
      ? { ...edge.physics, naturalLengthDp: spec.denseLinkDp }
      : { ...edge.physics, minLengthDp: spec.link16Dp };
  }
}

function createPinIconSvg(): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "node-pin-icon");
  svg.setAttribute("width", "10");
  svg.setAttribute("height", "10");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("fill", "none");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute(
    "d",
    "M5.5 2.5h5l-.8 4.2 1.8 1.8v1.2H8.6v3.8l-.6 1-.6-1V9.7H4.5V8.5l1.8-1.8-.8-4.2Z",
  );
  path.setAttribute("fill", "currentColor");
  svg.appendChild(path);
  return svg;
}

export function createGraphPlanetNode(
  rt: PlaygroundRuntime,
  opts: {
    id: string;
    displayName: string;
    variant: "compact-pill" | "swarm-dot";
    isCore?: boolean;
    defaultPhysics: PlanetPhysicsState;
  },
): ActiveNode {
  const { id, displayName, variant, isCore = false, defaultPhysics } = opts;
  const el = document.createElement("div");
  el.className = `planet-node ${variant}${isCore ? " is-core" : ""}`;
  const label = document.createElement("span");
  label.textContent = displayName;
  el.append(createPinIconSvg(), label);

  el.addEventListener("pointerdown", () => {
    rt.dispatch({ type: "nodeInteracted", id });
  });
  el.addEventListener("click", () => {
    rt.dispatch({ type: "selectNode", id, openTunerIfDesktop: true });
  });

  rt.controller.element.appendChild(el);
  const physics = resolveBaselinePlanetPhysics(defaultPhysics, rt.settings.preset);
  const planetHandle = rt.controller.planet(el, { id, physics });
  const dragHandle = rt.controller.drag(el);

  const node: ActiveNode = {
    id,
    displayName,
    el,
    planetHandle,
    dragHandle,
    defaultPhysics: { ...defaultPhysics },
    physics,
    lastFiniteRepulsionDp: defaultPhysics.repulsionRadiusDp,
  };
  syncNodeVisualClasses(node, rt.selectedNodeId, rt.settings.preset);
  rt.nodes.set(id, node);
  return node;
}

export function mountGraphScene(rt: PlaygroundRuntime): void {
  const spec = getGraphSpec(rt);
  const count = rt.settings.graphCount;
  const baseElasticity = DeponderPresets.balanced.planetElasticity;

  if (count === 16) {
    // 100% planar, 5-fold symmetric constellation centered on `hub` (1 + 5 + 10 = 16 nodes)
    const ids = [
      "hub",
      "c1", "c2", "c3", "c4", "c5",
      "p1", "leaf1", "p2", "leaf2", "p3", "leaf3", "p4", "leaf4", "p5", "leaf5",
    ];
    for (const id of ids) {
      const isHub = id === "hub";
      const isRing = id.startsWith("c");
      createGraphPlanetNode(rt, {
        id,
        displayName: id,
        variant: "compact-pill",
        isCore: isHub,
        defaultPhysics: {
          mass: isHub ? 5.0 : isRing ? 3.0 : 1.2,
          repulsionRadiusDp: isHub ? spec.hubRepDp : isRing ? spec.ringRepDp : spec.leafRepDp,
          elasticity: baseElasticity,
          pinned: isHub,
        },
      });
    }

    const pairs: Array<[string, string]> = [
      ["hub", "c1"], ["hub", "c2"], ["hub", "c3"], ["hub", "c4"], ["hub", "c5"],
      ["c1", "c2"], ["c2", "c3"], ["c3", "c4"], ["c4", "c5"], ["c5", "c1"],
      ["c1", "p1"], ["c1", "leaf1"],
      ["c2", "p2"], ["c2", "leaf2"],
      ["c3", "p3"], ["c3", "leaf3"],
      ["c4", "p4"], ["c4", "leaf4"],
      ["c5", "p5"], ["c5", "leaf5"],
    ];
    for (const [a, b] of pairs) {
      rt.addEdge(a, b);
    }
    rt.controller.unfold();
    return;
  }

  // 48-node planar 3-ring radial starburst (1 + 6 + 15 + 26 = 48 nodes, 47 edges)
  for (let i = 0; i < count; i += 1) {
    const id = `n${i}`;
    const isAnchor = i === 0;
    const isRing1 = i >= 1 && i <= 6;
    createGraphPlanetNode(rt, {
      id,
      displayName: isAnchor ? "core" : `#${i}`,
      variant: "swarm-dot",
      isCore: isAnchor,
      defaultPhysics: {
        mass: isAnchor ? 5.0 : isRing1 ? 3.0 : 1.2,
        repulsionRadiusDp: spec.denseRepDp,
        elasticity: baseElasticity,
        pinned: isAnchor,
      },
    });
  }

  // Ring 1 (n1..n6): 6 radial spokes from core
  for (let i = 1; i <= 6; i += 1) {
    rt.addEdge("n0", `n${i}`);
  }
  // Ring 2 (n7..n21, 15 nodes): [3, 2, 3, 2, 3, 2] across n1..n6
  const ring2Counts = [3, 2, 3, 2, 3, 2];
  let cursor = 7;
  for (let p = 1; p <= 6; p += 1) {
    for (let k = 0; k < ring2Counts[p - 1]; k += 1) {
      rt.addEdge(`n${p}`, `n${cursor}`);
      cursor += 1;
    }
  }
  // Ring 3 (n22..n47, 26 nodes): balanced radial schedule avoiding angular phase twist
  const ring3Counts = [2, 1, 2, 2, 2, 1, 2, 1, 2, 2, 2, 1, 2, 2, 2];
  for (let idx = 0; idx < ring3Counts.length; idx += 1) {
    const parent = 7 + idx;
    for (let k = 0; k < ring3Counts[idx] && cursor < count; k += 1) {
      rt.addEdge(`n${parent}`, `n${cursor}`);
      cursor += 1;
    }
  }
  rt.controller.unfold();
}
