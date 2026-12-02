// Playground-only SVG debug & selected-node field overlay built on Deponder's public world read APIs.
import type { PlaygroundRuntime } from "./types.js";

const SVG_NS = "http://www.w3.org/2000/svg";

function svgCircle(cls: string, cx: number, cy: number, r: number): SVGCircleElement {
  const circle = document.createElementNS(SVG_NS, "circle");
  circle.setAttribute("class", cls);
  circle.setAttribute("cx", cx.toFixed(1));
  circle.setAttribute("cy", cy.toFixed(1));
  circle.setAttribute("r", r.toFixed(1));
  return circle;
}

function appendPlanetField(
  frag: DocumentFragment,
  x: number,
  y: number,
  scale: number,
  repulsionRadiusDp: number,
  elasticity: number,
  isSelected: boolean,
  globalXRay: boolean,
): void {
  const isAttract = elasticity < -0.01;
  if (repulsionRadiusDp < 0) {
    if (!isSelected) return;
    const mod = isAttract ? " is-attract" : "";
    frag.append(
      svgCircle(`xray-infinite-ring${mod}`, x, y, 48 * scale),
      svgCircle(`xray-infinite-ring${mod}`, x, y, 88 * scale),
    );
    return;
  }
  if (repulsionRadiusDp <= 0) return;

  if (Math.abs(elasticity) <= 0.01) {
    if (isSelected || globalXRay) {
      frag.appendChild(svgCircle("xray-focus-neutral", x, y, repulsionRadiusDp * scale));
    }
    return;
  }

  if (isSelected) {
    const cls = isAttract ? "xray-focus-attract" : "xray-focus-repel";
    frag.appendChild(svgCircle(cls, x, y, repulsionRadiusDp * scale));
    return;
  }

  if (globalXRay) {
    const cls = isAttract ? "xray-attraction" : "xray-repulsion";
    frag.appendChild(svgCircle(cls, x, y, repulsionRadiusDp * scale));
  }
}

export class BlueprintXRay {
  private readonly svg: SVGSVGElement;
  private enabled = false;
  private selectedNodeId: string | null = null;
  private rafId: number | null = null;
  private getRuntime: () => PlaygroundRuntime | null;

  constructor(svg: SVGSVGElement, getRuntime: () => PlaygroundRuntime | null) {
    this.svg = svg;
    this.getRuntime = getRuntime;
  }

  private get isActive(): boolean {
    return this.enabled || this.selectedNodeId !== null;
  }

  private syncLoop(): void {
    if (!this.isActive) {
      this.stopLoop();
      this.svg.replaceChildren();
      return;
    }
    this.render();
    const rt = this.getRuntime();
    if (rt?.controller.isAwake) {
      this.startLoop();
    }
  }

  setEnabled(next: boolean): void {
    if (this.enabled === next) return;
    this.enabled = next;
    this.syncLoop();
  }

  setSelectedNode(id: string | null): void {
    if (this.selectedNodeId === id) return;
    this.selectedNodeId = id;
    this.syncLoop();
  }

  onWakeChange(isAwake: boolean): void {
    if (!this.isActive) return;
    if (isAwake) {
      this.startLoop();
    } else {
      this.stopLoop();
      this.render();
    }
  }

  private startLoop(): void {
    if (this.rafId !== null) return;
    const tick = (): void => {
      this.rafId = null;
      if (!this.isActive) return;
      this.render();
      const rt = this.getRuntime();
      if (rt?.controller.isAwake) {
        this.rafId = requestAnimationFrame(tick);
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  render(): void {
    if (!this.isActive) {
      this.svg.replaceChildren();
      return;
    }
    const rt = this.getRuntime();
    if (!rt) {
      this.svg.replaceChildren();
      return;
    }

    const { controller, nodes, edges } = rt;
    const world = controller.world;
    const scale = controller.scale;
    const vw = world.viewportWidthPx;
    const vh = world.viewportHeightPx;
    if (vw <= 0 || vh <= 0) return;

    const frag = document.createDocumentFragment();

    if (!this.enabled) {
      const node = this.selectedNodeId ? nodes.get(this.selectedNodeId) : null;
      const state = node ? world.getPlanetState(node.id) : null;
      if (node && state) {
        appendPlanetField(
          frag,
          state.x,
          state.y,
          scale,
          node.physics.repulsionRadiusDp,
          node.physics.elasticity,
          true,
          false,
        );
      }
      this.svg.replaceChildren(frag);
      return;
    }

    // 1. Viewport wall repulsion boundary
    const wallDp = controller.physics.wallRepulsionDp;
    if (wallDp >= 0) {
      const inset = Math.min(wallDp * scale, Math.min(vw, vh) * 0.48);
      const rect = document.createElementNS(SVG_NS, "rect");
      rect.setAttribute("class", "xray-wall");
      rect.setAttribute("x", inset.toFixed(1));
      rect.setAttribute("y", inset.toFixed(1));
      rect.setAttribute("width", Math.max(0, vw - inset * 2).toFixed(1));
      rect.setAttribute("height", Math.max(0, vh - inset * 2).toFixed(1));
      rect.setAttribute("rx", "12");
      frag.appendChild(rect);
    } else {
      const cx = vw * 0.5;
      const cy = vh * 0.5;
      const h = document.createElementNS(SVG_NS, "line");
      h.setAttribute("class", "xray-wall");
      h.setAttribute("x1", (cx - 28).toFixed(1));
      h.setAttribute("y1", cy.toFixed(1));
      h.setAttribute("x2", (cx + 28).toFixed(1));
      h.setAttribute("y2", cy.toFixed(1));
      const v = document.createElementNS(SVG_NS, "line");
      v.setAttribute("class", "xray-wall");
      v.setAttribute("x1", cx.toFixed(1));
      v.setAttribute("y1", (cy - 28).toFixed(1));
      v.setAttribute("x2", cx.toFixed(1));
      v.setAttribute("y2", (cy + 28).toFixed(1));
      frag.append(h, v);
    }

    // 2. Planet fields & mass centers
    for (const node of nodes.values()) {
      const state = world.getPlanetState(node.id);
      if (!state) continue;

      appendPlanetField(
        frag,
        state.x,
        state.y,
        scale,
        node.physics.repulsionRadiusDp,
        node.physics.elasticity,
        node.id === this.selectedNodeId,
        true,
      );

      const arm = 5;
      const c1 = document.createElementNS(SVG_NS, "line");
      c1.setAttribute("class", "xray-cross");
      c1.setAttribute("x1", (state.x - arm).toFixed(1));
      c1.setAttribute("y1", state.y.toFixed(1));
      c1.setAttribute("x2", (state.x + arm).toFixed(1));
      c1.setAttribute("y2", state.y.toFixed(1));
      const c2 = document.createElementNS(SVG_NS, "line");
      c2.setAttribute("class", "xray-cross");
      c2.setAttribute("x1", state.x.toFixed(1));
      c2.setAttribute("y1", (state.y - arm).toFixed(1));
      c2.setAttribute("x2", state.x.toFixed(1));
      c2.setAttribute("y2", (state.y + arm).toFixed(1));
      frag.append(c1, c2);
    }

    // 3. Rubber endpoint trims & visible span labels
    for (const edge of edges.values()) {
      const pose = world.getRubberState(edge.startId, edge.endId, edge.insets);
      if (!pose || !pose.isActive || pose.resolvedLength <= 0) continue;

      const half = pose.resolvedLength * 0.5;
      const sx = pose.resolvedCenterX - pose.directionX * half;
      const sy = pose.resolvedCenterY - pose.directionY * half;
      const ex = pose.resolvedCenterX + pose.directionX * half;
      const ey = pose.resolvedCenterY + pose.directionY * half;

      frag.append(
        svgCircle("xray-trim-dot", sx, sy, 2.8),
        svgCircle("xray-trim-dot", ex, ey, 2.8),
      );

      if (nodes.size <= 24) {
        const ox = -pose.directionY * 14;
        const oy = pose.directionX * 14;
        const text = document.createElementNS(SVG_NS, "text");
        text.setAttribute("class", "xray-span-label");
        text.setAttribute("x", (pose.resolvedCenterX + ox).toFixed(1));
        text.setAttribute("y", (pose.resolvedCenterY + oy + 3).toFixed(1));
        text.textContent = `${Math.round(pose.resolvedLength)}px`;
        frag.appendChild(text);
      }
    }

    this.svg.replaceChildren(frag);
  }
}
