import {
  DeponderRubberInsets,
  type DeponderArrowMode,
  type DeponderPresetName,
  type DeponderRubberInsetsSpec,
  type PlanetPhysicsOptions,
  type RubberPhysicsOptions,
} from "@cinpecan/deponder-core";
import { deponderRoot } from "./root.js";
import type {
  DeponderDefaultRubberHandle,
  DeponderDragOptions,
  DeponderHandle,
  DeponderPlanetOptions,
  DeponderRootController,
  DeponderRubberOptions,
  DeponderStretchOptions,
} from "./types.js";

const OBSERVED_CHILD_ATTRIBUTES = [
  "data-deponder-planet",
  "data-deponder-pinned",
  "data-deponder-mass",
  "data-deponder-repulsion",
  "data-deponder-elasticity",
  "data-deponder-drag",
  "data-deponder-touch-slop",
  "data-deponder-rubber",
  "data-deponder-start",
  "data-deponder-end",
  "data-deponder-insets",
  "data-deponder-natural-length",
  "data-deponder-stretch",
  "from",
  "to",
  "label",
  "arrow",
  "insets",
  "natural-length",
  "elasticity",
  "line-color",
  "label-color",
] as const;

function parseOptionalNumber(raw: string | null): number | undefined {
  if (raw === null || raw.trim() === "") return undefined;
  const n = Number(raw);
  return Number.isFinite(n) ? n : undefined;
}

function parseInsetsAttr(raw: string | null): DeponderRubberInsetsSpec {
  if (!raw) return DeponderRubberInsets.Default;
  const trimmed = raw.trim().toLowerCase();
  if (trimmed === "none") return DeponderRubberInsets.None;
  if (trimmed === "start" || trimmed === "startonly" || trimmed === "start-only") {
    return DeponderRubberInsets.startOnly();
  }
  if (trimmed === "end" || trimmed === "endonly" || trimmed === "end-only") {
    return DeponderRubberInsets.endOnly();
  }
  if (trimmed.startsWith("fixed:")) {
    const val = Number(trimmed.slice("fixed:".length));
    if (Number.isFinite(val) && val >= 0) {
      return DeponderRubberInsets.fixed(val);
    }
  }
  return DeponderRubberInsets.Default;
}

function parseArrowAttr(raw: string | null): DeponderArrowMode {
  switch (raw?.trim().toLowerCase()) {
    case "end":
      return "end";
    case "start":
      return "start";
    case "both":
      return "both";
    default:
      return "none";
  }
}

function parsePresetAttr(raw: string | null): DeponderPresetName {
  switch (raw?.trim().toLowerCase()) {
    case "crisp":
      return "crisp";
    case "galaxy":
    case "galaxyinfinite":
    case "galaxy-infinite":
      return "galaxyInfinite";
    default:
      return "balanced";
  }
}

function parseRubberPhysicsFromEl(el: Element): RubberPhysicsOptions | undefined {
  const elasticity = parseOptionalNumber(
    el.getAttribute("elasticity") ?? el.getAttribute("data-deponder-elasticity"),
  );
  const natRaw = (
    el.getAttribute("natural-length") ?? el.getAttribute("data-deponder-natural-length")
  )
    ?.trim()
    .toLowerCase();
  let naturalLengthDp: number | undefined;
  if (natRaw && natRaw !== "auto") {
    naturalLengthDp = parseOptionalNumber(natRaw);
  }
  if (elasticity === undefined && naturalLengthDp === undefined) return undefined;
  return { elasticity, naturalLengthDp };
}

function isInternalNode(node: Node | null): boolean {
  if (!node) return false;
  const el =
    typeof Element !== "undefined" && node instanceof Element
      ? node
      : node.parentElement;
  if (!el) return false;
  if (el.hasAttribute("data-deponder-internal")) return true;
  if (typeof el.closest === "function") {
    return el.closest("[data-deponder-internal]") !== null;
  }
  return false;
}

const BaseHTMLElement: typeof HTMLElement =
  typeof HTMLElement !== "undefined"
    ? HTMLElement
    : (class {} as typeof HTMLElement);

/**
 * Declarative `<deponder-root>` Web Component that auto-wires child elements marked with
 * `data-deponder-planet`, `data-deponder-drag`, `data-deponder-rubber`, `data-deponder-stretch`,
 * or `<deponder-rubber>`.
 */
export class DeponderRootElement extends BaseHTMLElement {
  static observedAttributes = ["preset", "scale"];

  private controller: DeponderRootController | null = null;
  private observer: MutationObserver | null = null;
  private readonly planetHandles = new Map<HTMLElement, DeponderHandle<DeponderPlanetOptions>>();
  private readonly dragHandles = new Map<HTMLElement, DeponderHandle<DeponderDragOptions>>();
  private readonly rubberHandles = new Map<HTMLElement, DeponderHandle<DeponderRubberOptions>>();
  private readonly stretchHandles = new Map<HTMLElement, DeponderHandle<DeponderStretchOptions>>();
  private readonly defaultRubberHandles = new Map<Element, DeponderDefaultRubberHandle>();
  private readonly hiddenRubberDisplay = new Map<Element, string>();

  get deponderController(): DeponderRootController | null {
    return this.controller;
  }

  connectedCallback(): void {
    this.teardownConnections();
    if (!this.style.position) {
      this.style.position = "relative";
    }
    if (!this.style.display) {
      this.style.display = "block";
    }
    const preset = parsePresetAttr(this.getAttribute("preset"));
    const scale = parseOptionalNumber(this.getAttribute("scale"));
    this.controller = deponderRoot(this, {
      physics: preset,
      scale,
      onWakeChange: (awake) => {
        this.toggleAttribute("data-awake", awake);
        this.dispatchEvent(new CustomEvent("deponderwakechange", { detail: { isAwake: awake } }));
      },
    });
    this.reconcileChildren();
    if (typeof MutationObserver !== "undefined") {
      this.observer = new MutationObserver((records) => {
        const hasRelevantMutation = records.some((record) => {
          if (isInternalNode(record.target)) return false;
          if (record.type === "childList") {
            for (let i = 0; i < record.addedNodes.length; i += 1) {
              if (!isInternalNode(record.addedNodes[i])) return true;
            }
            for (let i = 0; i < record.removedNodes.length; i += 1) {
              if (!isInternalNode(record.removedNodes[i])) return true;
            }
            return false;
          }
          return true;
        });
        if (hasRelevantMutation) {
          this.reconcileChildren();
        }
      });
      this.observer.observe(this, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: [...OBSERVED_CHILD_ATTRIBUTES],
      });
    }
  }

  disconnectedCallback(): void {
    this.teardownConnections();
  }

  private teardownConnections(): void {
    this.observer?.disconnect();
    this.observer = null;
    for (const [el, prevDisplay] of this.hiddenRubberDisplay) {
      if (typeof HTMLElement !== "undefined" && el instanceof HTMLElement) {
        el.style.display = prevDisplay;
      }
    }
    this.hiddenRubberDisplay.clear();
    for (const h of this.defaultRubberHandles.values()) h.destroy();
    for (const h of this.stretchHandles.values()) h.destroy();
    for (const h of this.rubberHandles.values()) h.destroy();
    for (const h of this.dragHandles.values()) h.destroy();
    for (const h of this.planetHandles.values()) h.destroy();
    this.defaultRubberHandles.clear();
    this.stretchHandles.clear();
    this.rubberHandles.clear();
    this.dragHandles.clear();
    this.planetHandles.clear();
    this.controller?.destroy();
    this.controller = null;
  }

  attributeChangedCallback(name: string, _oldValue: string | null, newValue: string | null): void {
    if (!this.controller) return;
    if (name === "preset") {
      this.controller.updatePhysics(parsePresetAttr(newValue));
    } else if (name === "scale") {
      const s = parseOptionalNumber(newValue);
      if (s !== undefined) this.controller.setScale(s);
    }
  }

  unfold(): void {
    this.controller?.unfold();
  }

  reconcileChildren(): void {
    const ctrl = this.controller;
    if (!ctrl) return;

    const seenPlanets = new Set<HTMLElement>();
    const seenDrags = new Set<HTMLElement>();
    const seenRubbers = new Set<HTMLElement>();
    const seenStretches = new Set<HTMLElement>();
    const seenDefaultRubbers = new Set<Element>();

    const allEls = this.querySelectorAll("*");
    for (let i = 0; i < allEls.length; i += 1) {
      const el = allEls[i];
      if (isInternalNode(el)) continue;

      if (el.tagName.toLowerCase() === "deponder-rubber") {
        if (this.syncDefaultRubberTag(ctrl, el)) {
          seenDefaultRubbers.add(el);
        }
        continue;
      }

      if (typeof HTMLElement === "undefined" || !(el instanceof HTMLElement)) {
        continue;
      }

      const planetId = el.getAttribute("data-deponder-planet");
      if (planetId && planetId.trim() !== "") {
        seenPlanets.add(el);
        const physics: PlanetPhysicsOptions = {
          pinned: el.hasAttribute("data-deponder-pinned") && el.getAttribute("data-deponder-pinned") !== "false",
          mass: parseOptionalNumber(el.getAttribute("data-deponder-mass")),
          repulsionRadiusDp: parseOptionalNumber(el.getAttribute("data-deponder-repulsion")),
          elasticity: parseOptionalNumber(el.getAttribute("data-deponder-elasticity")),
        };
        const existing = this.planetHandles.get(el);
        if (existing) {
          existing.update({ id: planetId, physics });
        } else {
          this.planetHandles.set(el, ctrl.planet(el, { id: planetId, physics }));
        }
      }

      const rubberAttr = el.getAttribute("data-deponder-rubber");
      const startAttr = el.getAttribute("data-deponder-start");
      const endAttr = el.getAttribute("data-deponder-end");
      let startId = startAttr;
      let endId = endAttr;
      if (rubberAttr && rubberAttr.includes(":")) {
        const parts = rubberAttr.split(":");
        startId = parts[0]?.trim() || null;
        endId = parts[1]?.trim() || null;
      }
      if (startId && endId) {
        seenRubbers.add(el);
        const opts: DeponderRubberOptions = {
          startId,
          endId,
          physics: parseRubberPhysicsFromEl(el),
          insets: parseInsetsAttr(el.getAttribute("data-deponder-insets")),
        };
        const existing = this.rubberHandles.get(el);
        if (existing) {
          existing.update(opts);
        } else {
          this.rubberHandles.set(el, ctrl.rubber(el, opts));
        }
      }

      if (el.hasAttribute("data-deponder-stretch")) {
        seenStretches.add(el);
        const enabled = el.getAttribute("data-deponder-stretch") !== "false";
        const existing = this.stretchHandles.get(el);
        if (existing) {
          existing.update({ enabled });
        } else {
          this.stretchHandles.set(el, ctrl.stretch(el, { enabled }));
        }
      }

      if (el.hasAttribute("data-deponder-drag")) {
        seenDrags.add(el);
        const enabled = el.getAttribute("data-deponder-drag") !== "false";
        const touchSlop = parseOptionalNumber(el.getAttribute("data-deponder-touch-slop"));
        const existing = this.dragHandles.get(el);
        if (existing) {
          existing.update({ enabled, touchSlop });
        } else {
          this.dragHandles.set(el, ctrl.drag(el, { enabled, touchSlop }));
        }
      }
    }

    for (const [el, handle] of this.defaultRubberHandles) {
      if (!seenDefaultRubbers.has(el)) {
        handle.destroy();
        this.defaultRubberHandles.delete(el);
        const prevDisplay = this.hiddenRubberDisplay.get(el);
        if (prevDisplay !== undefined && typeof HTMLElement !== "undefined" && el instanceof HTMLElement) {
          el.style.display = prevDisplay;
        }
        this.hiddenRubberDisplay.delete(el);
      }
    }
    for (const [el, handle] of this.stretchHandles) {
      if (!seenStretches.has(el)) {
        handle.destroy();
        this.stretchHandles.delete(el);
      }
    }
    for (const [el, handle] of this.rubberHandles) {
      if (!seenRubbers.has(el)) {
        handle.destroy();
        this.rubberHandles.delete(el);
      }
    }
    for (const [el, handle] of this.dragHandles) {
      if (!seenDrags.has(el)) {
        handle.destroy();
        this.dragHandles.delete(el);
      }
    }
    for (const [el, handle] of this.planetHandles) {
      if (!seenPlanets.has(el)) {
        handle.destroy();
        this.planetHandles.delete(el);
      }
    }
  }

  private syncDefaultRubberTag(ctrl: DeponderRootController, el: Element): boolean {
    const startId = el.getAttribute("from") ?? "";
    const endId = el.getAttribute("to") ?? "";
    if (!startId || !endId) return false;

    if (typeof HTMLElement !== "undefined" && el instanceof HTMLElement && !this.hiddenRubberDisplay.has(el)) {
      this.hiddenRubberDisplay.set(el, el.style.display);
      el.style.display = "none";
    }

    const opts = {
      startId,
      endId,
      label: el.getAttribute("label") ?? "",
      arrowMode: parseArrowAttr(el.getAttribute("arrow")),
      physics: parseRubberPhysicsFromEl(el),
      insets: parseInsetsAttr(el.getAttribute("insets")),
      style: {
        lineColor: el.getAttribute("line-color") ?? undefined,
        labelColor: el.getAttribute("label-color") ?? undefined,
      },
    };
    const existing = this.defaultRubberHandles.get(el);
    if (existing) {
      existing.update(opts);
    } else {
      this.defaultRubberHandles.set(el, ctrl.defaultRubber(opts));
    }
    return true;
  }
}

export function registerDeponderElements(tagName: string = "deponder-root"): void {
  if (typeof customElements === "undefined") return;
  if (!customElements.get(tagName)) {
    customElements.define(tagName, DeponderRootElement);
  }
}
