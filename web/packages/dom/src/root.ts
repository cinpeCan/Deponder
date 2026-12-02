import {
  DeponderRubberInsets,
  DeponderWorld,
  encodeEdgeKey,
  resolvePlanetPhysics,
  resolveRootPhysics,
  resolveRubberPhysics,
  type DeponderPreset,
  type DeponderPresetName,
  type DeponderRubberInsetsSpec,
  type PlanetPhysicsOptions,
  type ResolvedPlanetPhysics,
  type ResolvedRootPhysics,
  type ResolvedRubberPhysics,
  type RootPhysicsOptions,
  type RubberPhysicsOptions,
} from "@cinpecan/deponder-core";
import { createDefaultRubber } from "./default-rubber.js";
import { attachDeponderDrag } from "./drag.js";
import {
  insetsEqual,
  planetPhysicsEqual,
  rootPhysicsEqual,
  rubberPhysicsEqual,
} from "./equality.js";
import { DeponderStretchMath } from "./geometry.js";
import type {
  DeponderDefaultRubberHandle,
  DeponderDefaultRubberOptions,
  DeponderDragOptions,
  DeponderHandle,
  DeponderPlanetOptions,
  DeponderRootController,
  DeponderRootOptions,
  DeponderRubberOptions,
  DeponderStretchOptions,
  RubberVisualSlot,
} from "./types.js";

interface PlanetRecord {
  token: symbol;
  el: HTMLElement;
  id: string;
  physics: ResolvedPlanetPhysics;
  baseCenterX: number;
  baseCenterY: number;
  hasBaseOrigin: boolean;
  measuredWidth: number;
  measuredHeight: number;
  appliedDx: number;
  appliedDy: number;
  appliedScale: number;
  appliedZOrder: number;
}

interface RubberRecord {
  token: symbol;
  el: HTMLElement;
  startId: string;
  endId: string;
  edgeKey: string;
  physics: ResolvedRubberPhysics;
  insets: DeponderRubberInsetsSpec;
  explicitNonStretchedWidth: number;
  explicitAdaptiveContentWidth: number;
  onPoseUpdate?: (slot: RubberVisualSlot) => void;
  baseCenterX: number;
  baseCenterY: number;
  measuredWidth: number;
  measuredHeight: number;
  appliedTx: number;
  appliedTy: number;
  hasSyncedSpec: boolean;
  lastAdaptiveWidth: number;
  stretchChildren: Map<symbol, StretchRecord>;
  isDirectStretch: boolean;
  slot: RubberVisualSlot;
}

interface StretchRecord {
  token: symbol;
  el: HTMLElement;
  enabled: boolean;
  rubberToken: symbol | null;
  isDirectOnRubber: boolean;
  childLeftInRubber: number;
  childWidth: number;
}

function clamp(value: number, minVal: number, maxVal: number): number {
  return Math.max(minVal, Math.min(maxVal, value));
}

function makeHandle<TOptions>(
  onUpdate: (next: TOptions) => void,
  onDestroy: () => void,
): DeponderHandle<TOptions> {
  let destroyed = false;
  const destroy = (): void => {
    if (destroyed) return;
    destroyed = true;
    onDestroy();
  };
  const fn = (() => {
    destroy();
  }) as DeponderHandle<TOptions>;
  fn.update = (next: TOptions) => {
    if (!destroyed) onUpdate(next);
  };
  fn.destroy = destroy;
  return fn;
}

function makeTrackedHandle<TOptions>(
  onUpdate: (next: TOptions) => void,
  onDestroy: () => void,
  activeDisposers: Set<() => void>,
): DeponderHandle<TOptions> {
  let disposed = false;
  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    activeDisposers.delete(dispose);
    onDestroy();
  };
  activeDisposers.add(dispose);
  return makeHandle(onUpdate, dispose);
}

interface ElementLayoutMetrics {
  centerX: number;
  centerY: number;
  width: number;
  height: number;
}

function measureElementBaseInRoot(
  el: HTMLElement,
  rootEl: HTMLElement,
  appliedDx: number,
  appliedDy: number,
  appliedScale: number,
): ElementLayoutMetrics {
  // Prefer offsetParent chain when it resolves cleanly to rootEl because offsetLeft/offsetTop
  // are completely immune to CSS translate/scale/transform.
  let cur: HTMLElement | null = el;
  let offsetSumX = 0;
  let offsetSumY = 0;
  let reachedRoot = false;
  let hops = 0;
  while (cur && cur !== rootEl && hops < 32) {
    offsetSumX += cur.offsetLeft;
    offsetSumY += cur.offsetTop;
    const parent = cur.offsetParent as HTMLElement | null;
    if (!parent) break;
    if (parent === rootEl) {
      offsetSumX -= rootEl.scrollLeft || 0;
      offsetSumY -= rootEl.scrollTop || 0;
      reachedRoot = true;
      break;
    }
    offsetSumX += (parent.clientLeft || 0) - (parent.scrollLeft || 0);
    offsetSumY += (parent.clientTop || 0) - (parent.scrollTop || 0);
    cur = parent;
    hops += 1;
  }

  if (reachedRoot) {
    const w = el.offsetWidth || el.getBoundingClientRect().width;
    const h = el.offsetHeight || el.getBoundingClientRect().height;
    return {
      centerX: offsetSumX + w * 0.5,
      centerY: offsetSumY + h * 0.5,
      width: w,
      height: h,
    };
  }

  const rootRect = rootEl.getBoundingClientRect();
  const rect = el.getBoundingClientRect();
  const safeScale = appliedScale > 1e-4 ? appliedScale : 1;
  const width = el.offsetWidth > 0 ? el.offsetWidth : rect.width / safeScale;
  const height = el.offsetHeight > 0 ? el.offsetHeight : rect.height / safeScale;
  const visualCenterX = rect.left - rootRect.left + rect.width * 0.5;
  const visualCenterY = rect.top - rootRect.top + rect.height * 0.5;

  return {
    centerX: visualCenterX - appliedDx,
    centerY: visualCenterY - appliedDy,
    width,
    height,
  };
}

function measureChildInRubber(
  childEl: HTMLElement,
  rubberEl: HTMLElement,
  rubberWidth: number,
  rubberEffectiveScale: number,
): { left: number; width: number } {
  if (childEl.offsetParent === rubberEl && childEl.offsetWidth > 0) {
    return {
      left: childEl.offsetLeft,
      width: childEl.offsetWidth,
    };
  }
  const rubberRect = rubberEl.getBoundingClientRect();
  const childRect = childEl.getBoundingClientRect();
  const safeParentScale = rubberEffectiveScale > 1e-4 ? rubberEffectiveScale : 1;
  const width = childEl.offsetWidth > 0 ? childEl.offsetWidth : childRect.width / safeParentScale;
  if (rubberRect.width > 0 && rubberWidth > 0) {
    const left = (childRect.left - rubberRect.left) / safeParentScale;
    return { left, width };
  }
  return {
    left: childEl.offsetLeft,
    width,
  };
}

/**
 * Attaches a Deponder force-directed physics world to an arbitrary DOM container (`HTMLElement`).
 *
 * Updates planet and rubber nodes exclusively through CSS Individual Transform Properties
 * (`style.translate`, `style.scale`, `style.rotate`) so existing `style.transform` rules
 * (such as Tailwind `hover:scale-105`) remain untouched and per-frame layout reflow is zero.
 */
export function deponderRoot(
  rootEl: HTMLElement,
  options: DeponderRootOptions = {},
): DeponderRootController {
  let currentPhysics: ResolvedRootPhysics = resolveRootPhysics(options.physics);
  let currentScale = clamp(
    options.scale ?? currentPhysics.initScale,
    currentPhysics.minScale,
    currentPhysics.maxScale,
  );
  const world = new DeponderWorld(currentPhysics, 1.0);
  const autoStart = options.autoStart ?? true;
  const onWakeChange = options.onWakeChange;

  // Establish an isolated stacking context so z-index: -1 rubbers sit above the root's
  // background/border and below all planet nodes.
  const previousIsolation = rootEl.style.isolation;
  if (!previousIsolation) {
    rootEl.style.isolation = "isolate";
  }

  let viewportWidth = 0;
  let viewportHeight = 0;
  let energyAwake = false;
  let pendingUnfold = false;
  let isAwake = false;
  let destroyed = false;
  let rafId: number | null = null;
  let lastFrameMs: number | null = null;

  const planetsByToken = new Map<symbol, PlanetRecord>();
  const planetTokenByEl = new WeakMap<Element, symbol>();
  const activePlanetById = new Map<string, symbol>();

  const rubbersByToken = new Map<symbol, RubberRecord>();
  const rubberTokenByEl = new WeakMap<Element, symbol>();
  const activeRubberByKey = new Map<string, symbol>();

  const stretchesByToken = new Map<symbol, StretchRecord>();

  const zOrderByPlanetId = new Map<string, number>();
  let nextZOrder = 1;

  const activeDisposers = new Set<() => void>();

  const resizeTargetLookup = new WeakMap<Element, Set<() => void>>();
  const resizeObserver =
    typeof ResizeObserver !== "undefined"
      ? new ResizeObserver((entries) => {
          for (const entry of entries) {
            const callbacks = resizeTargetLookup.get(entry.target);
            if (!callbacks) continue;
            for (const cb of callbacks) {
              cb();
            }
          }
        })
      : null;

  function observeElement(el: HTMLElement, callback: () => void): void {
    let callbacks = resizeTargetLookup.get(el);
    if (!callbacks) {
      callbacks = new Set();
      resizeTargetLookup.set(el, callbacks);
      resizeObserver?.observe(el);
    }
    callbacks.add(callback);
  }

  function unobserveElement(el: HTMLElement, callback: () => void): void {
    const callbacks = resizeTargetLookup.get(el);
    if (!callbacks) return;
    callbacks.delete(callback);
    if (callbacks.size === 0) {
      resizeTargetLookup.delete(el);
      resizeObserver?.unobserve(el);
    }
  }

  function setAwakeState(next: boolean): void {
    if (isAwake === next) return;
    isAwake = next;
    onWakeChange?.(next);
  }

  function cancelScheduledFrame(): void {
    if (rafId !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(rafId);
    }
    rafId = null;
    lastFrameMs = null;
  }

  function syncLoopState(): void {
    if (destroyed) {
      cancelScheduledFrame();
      setAwakeState(false);
      return;
    }
    const shouldRun = energyAwake && world.planetCount > 0;
    setAwakeState(shouldRun);
    if (!shouldRun) {
      cancelScheduledFrame();
      return;
    }
    if (autoStart && rafId === null && typeof requestAnimationFrame === "function") {
      rafId = requestAnimationFrame(onAnimationFrame);
    }
  }

  function onAnimationFrame(nowMs: number): void {
    rafId = null;
    if (destroyed || !energyAwake) {
      lastFrameMs = null;
      return;
    }
    const dt =
      lastFrameMs === null
        ? 1 / 60
        : clamp((nowMs - lastFrameMs) / 1000, 1 / 240, 0.032);
    lastFrameMs = nowMs;
    const keepRunning = stepFrame(dt);
    if (keepRunning && autoStart && !destroyed && rafId === null && typeof requestAnimationFrame === "function") {
      rafId = requestAnimationFrame(onAnimationFrame);
    }
  }

  function handleVisibilityChange(): void {
    if (typeof document !== "undefined" && document.visibilityState === "visible") {
      lastFrameMs = null;
    }
  }

  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", handleVisibilityChange);
  }

  function measureViewport(): void {
    const rect = rootEl.getBoundingClientRect();
    const w = Math.max(0, rootEl.clientWidth || rect.width);
    const h = Math.max(0, rootEl.clientHeight || rect.height);
    if (Math.abs(w - viewportWidth) < 0.01 && Math.abs(h - viewportHeight) < 0.01) {
      return;
    }
    const hadPreviousSize = viewportWidth > 0 && viewportHeight > 0;
    viewportWidth = w;
    viewportHeight = h;
    world.updateViewport(w, h);
    if (hadPreviousSize) {
      syncAllElementLayouts();
    }
    completeReduction(world.planetCount > 0 ? true : undefined, true);
  }

  observeElement(rootEl, measureViewport);

  function resolvedNonStretchedWidth(record: RubberRecord): number {
    if (record.explicitNonStretchedWidth >= 0) {
      return record.explicitNonStretchedWidth;
    }
    let maxChildW = -1;
    for (const child of record.stretchChildren.values()) {
      if (child.enabled && child.childWidth > maxChildW) {
        maxChildW = child.childWidth;
      }
    }
    if (maxChildW < 0) return record.measuredWidth;
    if (record.measuredWidth > maxChildW) return record.measuredWidth;
    return 0;
  }

  function resolvedAdaptiveContentWidth(record: RubberRecord): number {
    if (record.explicitAdaptiveContentWidth >= 0) {
      return record.explicitAdaptiveContentWidth;
    }
    if (record.isDirectStretch) return 0;
    return resolvedNonStretchedWidth(record);
  }

  function effectiveContainerScale(record: RubberRecord, spanLen: number, poseScale: number): number {
    if (spanLen <= 0 || poseScale <= 0) return 0;
    if (record.isDirectStretch) return poseScale;
    const nonStretchedW = resolvedNonStretchedWidth(record);
    if (nonStretchedW > 0 && spanLen < nonStretchedW * poseScale) {
      return Math.max(0, spanLen / nonStretchedW);
    }
    return poseScale;
  }

  function syncVisualSlots(): void {
    for (const record of planetsByToken.values()) {
      const isPrimary = activePlanetById.get(record.id) === record.token;
      const body = isPrimary ? world.getPlanetState(record.id) : null;
      const nextDx = body && record.hasBaseOrigin ? body.x - record.baseCenterX : 0;
      const nextDy = body && record.hasBaseOrigin ? body.y - record.baseCenterY : 0;
      const nextScale = body ? currentScale : 1;
      const nextZ = zOrderByPlanetId.get(record.id) ?? 0;

      if (
        Math.abs(record.appliedDx - nextDx) > 1e-4 ||
        Math.abs(record.appliedDy - nextDy) > 1e-4
      ) {
        record.appliedDx = nextDx;
        record.appliedDy = nextDy;
        record.el.style.translate =
          Math.abs(nextDx) < 1e-4 && Math.abs(nextDy) < 1e-4
            ? ""
            : `${nextDx}px ${nextDy}px 0px`;
      }
      if (Math.abs(record.appliedScale - nextScale) > 1e-4) {
        record.appliedScale = nextScale;
        record.el.style.scale = Math.abs(nextScale - 1) < 1e-4 ? "" : String(nextScale);
      }
      if (record.appliedZOrder !== nextZ) {
        record.appliedZOrder = nextZ;
        record.el.style.zIndex = nextZ > 0 ? String(nextZ) : "";
      }
    }

    for (const record of rubbersByToken.values()) {
      const isPrimary = activeRubberByKey.get(record.edgeKey) === record.token;
      const pose = isPrimary
        ? world.getRubberState(record.startId, record.endId, record.insets)
        : null;

      if (!pose || !pose.isActive || pose.centerDistance <= 1e-4) {
        record.slot.visible = false;
        record.slot.spanLength = 0;
        record.slot.effectiveScale = 1;
        record.slot.poseScale = 1;
        record.slot.measuredWidth = record.measuredWidth;
      } else {
        const spanLen = pose.resolvedLength;
        const effScale = effectiveContainerScale(record, spanLen, pose.scale);
        record.slot.visible = spanLen > 0 && effScale > 0;
        record.slot.centerX = pose.resolvedCenterX;
        record.slot.centerY = pose.resolvedCenterY;
        record.slot.spanLength = spanLen;
        record.slot.rotationDeg = pose.rotationDeg;
        record.slot.effectiveScale = effScale;
        record.slot.poseScale = pose.scale;
        record.slot.measuredWidth = record.measuredWidth;
      }

      if (record.onPoseUpdate) {
        record.onPoseUpdate(record.slot);
      } else {
        applyRubberElementTransform(record);
      }
      syncStretchChildrenForRubber(record);
    }
  }

  function applyRubberElementTransform(record: RubberRecord): void {
    const slot = record.slot;
    const el = record.el;
    if (!slot.visible || record.measuredWidth <= 0 || slot.spanLength <= 0 || slot.effectiveScale <= 0) {
      record.appliedTx = 0;
      record.appliedTy = 0;
      el.style.opacity = "0";
      el.style.pointerEvents = "none";
      return;
    }

    const scaleX = record.isDirectStretch
      ? DeponderStretchMath.computeStretchScaleX(slot.spanLength, record.measuredWidth, 1.0)
      : slot.effectiveScale;
    const scaleY = record.isDirectStretch ? slot.poseScale : slot.effectiveScale;
    const tx = slot.centerX - record.baseCenterX;
    const ty = slot.centerY - record.baseCenterY;

    record.appliedTx = tx;
    record.appliedTy = ty;
    el.style.opacity = "1";
    el.style.pointerEvents = "";
    el.style.translate = `${tx}px ${ty}px 0px`;
    el.style.rotate = `${slot.rotationDeg}deg`;
    el.style.scale = `${scaleX} ${scaleY}`;
    if (!el.style.zIndex) {
      el.style.zIndex = "-1";
    }
  }

  function syncStretchChildrenForRubber(rubber: RubberRecord): void {
    for (const stretch of rubber.stretchChildren.values()) {
      if (stretch.isDirectOnRubber) continue;
      if (!stretch.enabled) {
        stretch.el.style.scale = "";
        stretch.el.style.translate = "";
        continue;
      }
      if (!rubber.slot.visible || stretch.childWidth <= 0) {
        stretch.el.style.scale = "0 1";
        continue;
      }
      const scaleX = DeponderStretchMath.computeStretchScaleX(
        rubber.slot.spanLength,
        stretch.childWidth,
        rubber.slot.effectiveScale,
      );
      const alignTx = DeponderStretchMath.computeChildStretchCenterAlignTx(
        rubber.slot.measuredWidth,
        stretch.childLeftInRubber,
        stretch.childWidth,
      );
      stretch.el.style.scale = `${scaleX} 1`;
      stretch.el.style.translate = `${alignTx}px 0px 0px`;
    }
  }

  function completeReduction(energized: boolean | undefined, syncSlots: boolean): void {
    if (syncSlots) {
      syncVisualSlots();
    }
    if (energized === true && world.planetCount > 0) {
      energyAwake = true;
    } else if (energized === false || world.planetCount === 0) {
      energyAwake = false;
    }
    syncLoopState();
  }

  function rebindPrimaryPlanet(id: string): void {
    if (activePlanetById.has(id)) return;
    for (const candidate of planetsByToken.values()) {
      if (candidate.id === id) {
        activePlanetById.set(id, candidate.token);
        const startX = candidate.hasBaseOrigin ? candidate.baseCenterX : viewportWidth * 0.5;
        const startY = candidate.hasBaseOrigin ? candidate.baseCenterY : viewportHeight * 0.5;
        world.upsertPlanet(id, startX, startY, candidate.physics, currentScale);
        if (candidate.measuredWidth > 0 || candidate.measuredHeight > 0) {
          world.setBodySize(id, candidate.measuredWidth, candidate.measuredHeight, currentScale);
        }
        break;
      }
    }
  }

  function syncPlanetRecord(record: PlanetRecord, nextId: string, nextPhysics: PlanetPhysicsOptions | undefined): void {
    const resolved = resolvePlanetPhysics(nextPhysics);
    const prevId = record.id;
    const existingOwner = activePlanetById.get(nextId);
    if (existingOwner && existingOwner !== record.token) {
      throw new Error(`Duplicate deponderPlanet id '${nextId}' under the same deponderRoot.`);
    }

    if (prevId !== nextId && activePlanetById.get(prevId) === record.token) {
      activePlanetById.delete(prevId);
      zOrderByPlanetId.delete(prevId);
      world.removePlanet(prevId, currentScale);
      rebindPrimaryPlanet(prevId);
    }

    const metrics = measureElementBaseInRoot(
      record.el,
      rootEl,
      record.appliedDx,
      record.appliedDy,
      record.appliedScale,
    );

    const idChanged = prevId !== nextId;
    const wasRegistered = activePlanetById.get(nextId) === record.token;
    const physicsChanged = !planetPhysicsEqual(record.physics, resolved);

    record.id = nextId;
    record.physics = resolved;
    const hadOrigin = record.hasBaseOrigin;
    record.baseCenterX = metrics.centerX;
    record.baseCenterY = metrics.centerY;
    record.hasBaseOrigin = true;
    const sizeChanged =
      Math.abs(record.measuredWidth - metrics.width) > 0.01 ||
      Math.abs(record.measuredHeight - metrics.height) > 0.01;
    record.measuredWidth = metrics.width;
    record.measuredHeight = metrics.height;
    activePlanetById.set(nextId, record.token);

    let woke = false;
    if (!wasRegistered || idChanged) {
      world.upsertPlanet(nextId, metrics.centerX, metrics.centerY, resolved, currentScale);
      world.setBodySize(nextId, metrics.width, metrics.height, currentScale);
      woke = true;
    } else {
      if (physicsChanged) {
        world.upsertPlanet(nextId, metrics.centerX, metrics.centerY, resolved, currentScale);
        woke = true;
      }
      if (!hadOrigin) {
        world.setBodyPosition(nextId, metrics.centerX, metrics.centerY, currentScale);
        woke = true;
      }
      if (sizeChanged) {
        world.setBodySize(nextId, metrics.width, metrics.height, currentScale);
        woke = true;
      }
    }

    if (pendingUnfold && world.planetCount > 0 && viewportWidth > 0 && viewportHeight > 0) {
      woke = true;
    }

    completeReduction(woke ? true : undefined, woke);
  }

  function syncRubberRecord(record: RubberRecord, nextOptions?: DeponderRubberOptions): void {
    const prevStartId = record.startId;
    const prevEndId = record.endId;
    const prevEdgeKey = record.edgeKey;
    const prevPhysics = record.physics;
    const prevInsets = record.insets;
    const prevNonStretchedW = record.explicitNonStretchedWidth;
    const prevAdaptiveExplicitW = record.explicitAdaptiveContentWidth;
    const prevOnPoseUpdate = record.onPoseUpdate;
    const prevBaseCenterX = record.baseCenterX;
    const prevBaseCenterY = record.baseCenterY;
    const prevMeasuredW = record.measuredWidth;
    const prevMeasuredH = record.measuredHeight;
    const prevLastAdaptiveW = record.lastAdaptiveWidth;

    if (nextOptions) {
      const nextKey = encodeEdgeKey(nextOptions.startId, nextOptions.endId);
      const conflict = activeRubberByKey.get(nextKey);
      if (conflict && conflict !== record.token) {
        throw new Error(
          `Duplicate deponderRubber for edge ('${nextOptions.startId}', '${nextOptions.endId}') under the same deponderRoot.`,
        );
      }
      if (prevEdgeKey !== nextKey && activeRubberByKey.get(prevEdgeKey) === record.token) {
        activeRubberByKey.delete(prevEdgeKey);
        world.removeRubber(prevStartId, prevEndId, currentScale);
      }
      record.startId = nextOptions.startId;
      record.endId = nextOptions.endId;
      record.edgeKey = nextKey;
      record.physics = resolveRubberPhysics(nextOptions.physics);
      record.insets = nextOptions.insets ?? DeponderRubberInsets.Default;
      record.explicitNonStretchedWidth = nextOptions.explicitNonStretchedWidth ?? -1;
      record.explicitAdaptiveContentWidth = nextOptions.explicitAdaptiveContentWidth ?? -1;
      record.onPoseUpdate = nextOptions.onPoseUpdate;
    }

    if (!record.onPoseUpdate) {
      const metrics = measureElementBaseInRoot(
        record.el,
        rootEl,
        record.appliedTx,
        record.appliedTy,
        1,
      );
      record.baseCenterX = metrics.centerX;
      record.baseCenterY = metrics.centerY;
      record.measuredWidth = metrics.width;
      record.measuredHeight = metrics.height;
    } else if (record.explicitNonStretchedWidth >= 0) {
      record.measuredWidth = record.explicitNonStretchedWidth;
    }

    activeRubberByKey.set(record.edgeKey, record.token);
    const adaptiveW = resolvedAdaptiveContentWidth(record);

    const specChanged =
      !record.hasSyncedSpec ||
      prevStartId !== record.startId ||
      prevEndId !== record.endId ||
      !rubberPhysicsEqual(prevPhysics, record.physics) ||
      Math.abs(prevLastAdaptiveW - adaptiveW) > 0.01;

    const visualChanged =
      !insetsEqual(prevInsets, record.insets) ||
      prevNonStretchedW !== record.explicitNonStretchedWidth ||
      prevAdaptiveExplicitW !== record.explicitAdaptiveContentWidth ||
      prevOnPoseUpdate !== record.onPoseUpdate ||
      Math.abs(prevBaseCenterX - record.baseCenterX) > 0.01 ||
      Math.abs(prevBaseCenterY - record.baseCenterY) > 0.01 ||
      Math.abs(prevMeasuredW - record.measuredWidth) > 0.01 ||
      Math.abs(prevMeasuredH - record.measuredHeight) > 0.01;

    if (!specChanged && !visualChanged) {
      return;
    }

    record.hasSyncedSpec = true;
    record.lastAdaptiveWidth = adaptiveW;
    if (specChanged) {
      world.upsertRubber(record.startId, record.endId, record.physics, adaptiveW, currentScale);
    }
    completeReduction(specChanged && world.planetCount > 0 ? true : undefined, true);
  }

  function findEnclosingRubber(el: HTMLElement): { token: symbol; isDirect: boolean } | null {
    const direct = rubberTokenByEl.get(el);
    if (direct && rubbersByToken.has(direct)) {
      return { token: direct, isDirect: true };
    }
    let cur: Element | null = el.parentElement;
    while (cur && cur !== rootEl) {
      const token = rubberTokenByEl.get(cur);
      if (token && rubbersByToken.has(token)) {
        return { token, isDirect: false };
      }
      cur = cur.parentElement;
    }
    return null;
  }

  function syncStretchRecord(record: StretchRecord): void {
    const enclosing = findEnclosingRubber(record.el);
    if (record.rubberToken && (!enclosing || enclosing.token !== record.rubberToken)) {
      const oldRubber = rubbersByToken.get(record.rubberToken);
      if (oldRubber) {
        oldRubber.stretchChildren.delete(record.token);
        oldRubber.isDirectStretch = Array.from(oldRubber.stretchChildren.values()).some(
          (c) => c.enabled && c.isDirectOnRubber,
        );
      }
      record.rubberToken = null;
    }

    if (!enclosing) return;
    const rubber = rubbersByToken.get(enclosing.token);
    if (!rubber) return;

    record.rubberToken = enclosing.token;
    record.isDirectOnRubber = enclosing.isDirect;
    if (!enclosing.isDirect) {
      const measured = measureChildInRubber(
        record.el,
        rubber.el,
        rubber.measuredWidth,
        rubber.slot.effectiveScale,
      );
      record.childLeftInRubber = measured.left;
      record.childWidth = measured.width;
    }
    rubber.stretchChildren.set(record.token, record);
    rubber.isDirectStretch = Array.from(rubber.stretchChildren.values()).some(
      (c) => c.enabled && c.isDirectOnRubber,
    );
    syncRubberRecord(rubber);
  }

  function stepFrame(dtSeconds: number): boolean {
    if (destroyed) return false;
    if (pendingUnfold && world.planetCount > 0 && viewportWidth > 0 && viewportHeight > 0) {
      pendingUnfold = false;
      world.unfold();
    }
    const keepRunning = world.stepSync(dtSeconds, currentScale);
    completeReduction(keepRunning ? undefined : false, true);
    return keepRunning;
  }

  function syncAllElementLayouts(): void {
    for (const record of planetsByToken.values()) {
      syncPlanetRecord(record, record.id, record.physics);
    }
    for (const record of rubbersByToken.values()) {
      syncRubberRecord(record);
    }
    for (const record of stretchesByToken.values()) {
      syncStretchRecord(record);
    }
  }

  measureViewport();

  const controller: DeponderRootController = {
    element: rootEl,
    world,
    get physics() {
      return currentPhysics;
    },
    get scale() {
      return currentScale;
    },
    get isAwake() {
      return isAwake;
    },

    planet(el: HTMLElement, planetOptions: DeponderPlanetOptions): DeponderHandle<DeponderPlanetOptions> {
      if (destroyed) {
        return makeHandle(() => {}, () => {});
      }
      const existingOwner = activePlanetById.get(planetOptions.id);
      if (existingOwner) {
        throw new Error(
          `Duplicate deponderPlanet id '${planetOptions.id}' under the same deponderRoot.`,
        );
      }

      const token = Symbol(`planet:${planetOptions.id}`);
      const record: PlanetRecord = {
        token,
        el,
        id: planetOptions.id,
        physics: resolvePlanetPhysics(planetOptions.physics),
        baseCenterX: 0,
        baseCenterY: 0,
        hasBaseOrigin: false,
        measuredWidth: 0,
        measuredHeight: 0,
        appliedDx: 0,
        appliedDy: 0,
        appliedScale: 1,
        appliedZOrder: 0,
      };
      planetsByToken.set(token, record);
      planetTokenByEl.set(el, token);

      const syncThis = (): void => {
        if (planetsByToken.has(token)) {
          syncPlanetRecord(record, record.id, record.physics);
        }
      };
      observeElement(el, syncThis);
      syncPlanetRecord(record, planetOptions.id, planetOptions.physics);

      return makeTrackedHandle<DeponderPlanetOptions>(
        (next) => {
          syncPlanetRecord(record, next.id, next.physics);
        },
        () => {
          unobserveElement(el, syncThis);
          if (planetTokenByEl.get(el) === token) {
            planetTokenByEl.delete(el);
          }
          planetsByToken.delete(token);
          el.style.translate = "";
          el.style.scale = "";
          el.style.zIndex = "";
          if (activePlanetById.get(record.id) === token) {
            activePlanetById.delete(record.id);
            zOrderByPlanetId.delete(record.id);
            world.removePlanet(record.id, currentScale);
            rebindPrimaryPlanet(record.id);
            completeReduction(world.planetCount > 0 ? true : false, true);
          }
        },
        activeDisposers,
      );
    },

    rubber(el: HTMLElement, rubberOptions: DeponderRubberOptions): DeponderHandle<DeponderRubberOptions> {
      if (destroyed) {
        return makeHandle(() => {}, () => {});
      }
      const edgeKey = encodeEdgeKey(rubberOptions.startId, rubberOptions.endId);
      if (activeRubberByKey.has(edgeKey)) {
        throw new Error(
          `Duplicate deponderRubber for edge ('${rubberOptions.startId}', '${rubberOptions.endId}') under the same deponderRoot.`,
        );
      }

      const token = Symbol(`rubber:${rubberOptions.startId}:${rubberOptions.endId}`);
      const record: RubberRecord = {
        token,
        el,
        startId: rubberOptions.startId,
        endId: rubberOptions.endId,
        edgeKey,
        physics: resolveRubberPhysics(rubberOptions.physics),
        insets: rubberOptions.insets ?? DeponderRubberInsets.Default,
        explicitNonStretchedWidth: rubberOptions.explicitNonStretchedWidth ?? -1,
        explicitAdaptiveContentWidth: rubberOptions.explicitAdaptiveContentWidth ?? -1,
        onPoseUpdate: rubberOptions.onPoseUpdate,
        baseCenterX: 0,
        baseCenterY: 0,
        measuredWidth: 0,
        measuredHeight: 0,
        appliedTx: 0,
        appliedTy: 0,
        hasSyncedSpec: false,
        lastAdaptiveWidth: -1,
        stretchChildren: new Map(),
        isDirectStretch: false,
        slot: {
          visible: false,
          centerX: 0,
          centerY: 0,
          spanLength: 0,
          rotationDeg: 0,
          effectiveScale: 1,
          poseScale: 1,
          measuredWidth: 0,
        },
      };
      rubbersByToken.set(token, record);
      rubberTokenByEl.set(el, token);

      const syncThis = (): void => {
        if (rubbersByToken.has(token)) {
          syncRubberRecord(record);
        }
      };
      if (!rubberOptions.onPoseUpdate) {
        observeElement(el, syncThis);
      }
      syncRubberRecord(record, rubberOptions);
      for (const stretch of stretchesByToken.values()) {
        if (stretch.rubberToken === null) {
          syncStretchRecord(stretch);
        }
      }

      return makeTrackedHandle<DeponderRubberOptions>(
        (next) => {
          syncRubberRecord(record, next);
        },
        () => {
          unobserveElement(el, syncThis);
          if (rubberTokenByEl.get(el) === token) {
            rubberTokenByEl.delete(el);
          }
          rubbersByToken.delete(token);
          for (const child of record.stretchChildren.values()) {
            const wasDirect = child.isDirectOnRubber;
            child.rubberToken = null;
            child.isDirectOnRubber = false;
            if (!wasDirect) {
              child.el.style.scale = "";
              child.el.style.translate = "";
            }
          }
          record.stretchChildren.clear();
          record.appliedTx = 0;
          record.appliedTy = 0;
          if (!record.onPoseUpdate) {
            el.style.translate = "";
            el.style.rotate = "";
            el.style.scale = "";
            el.style.opacity = "";
            el.style.pointerEvents = "";
          }
          if (activeRubberByKey.get(record.edgeKey) === token) {
            activeRubberByKey.delete(record.edgeKey);
            world.removeRubber(record.startId, record.endId, currentScale);
            completeReduction(world.planetCount > 0 ? true : undefined, true);
          }
        },
        activeDisposers,
      );
    },

    stretch(el: HTMLElement, stretchOptions: DeponderStretchOptions = {}): DeponderHandle<DeponderStretchOptions> {
      if (destroyed) {
        return makeHandle(() => {}, () => {});
      }
      const token = Symbol("stretch");
      const record: StretchRecord = {
        token,
        el,
        enabled: stretchOptions.enabled ?? true,
        rubberToken: null,
        isDirectOnRubber: false,
        childLeftInRubber: 0,
        childWidth: 0,
      };
      stretchesByToken.set(token, record);
      const syncStretchThis = (): void => syncStretchRecord(record);
      observeElement(el, syncStretchThis);
      syncStretchRecord(record);

      return makeTrackedHandle<DeponderStretchOptions>(
        (next) => {
          const nextEnabled = next.enabled ?? true;
          if (record.enabled === nextEnabled && record.rubberToken !== null) return;
          record.enabled = nextEnabled;
          syncStretchRecord(record);
        },
        () => {
          unobserveElement(el, syncStretchThis);
          stretchesByToken.delete(token);
          el.style.scale = "";
          el.style.translate = "";
          if (record.rubberToken) {
            const rubber = rubbersByToken.get(record.rubberToken);
            if (rubber) {
              rubber.stretchChildren.delete(token);
              rubber.isDirectStretch = Array.from(rubber.stretchChildren.values()).some(
                (c) => c.enabled && c.isDirectOnRubber,
              );
              syncRubberRecord(rubber);
            }
          }
        },
        activeDisposers,
      );
    },

    drag(el: HTMLElement, dragOptions: DeponderDragOptions = {}): DeponderHandle<DeponderDragOptions> {
      if (destroyed) {
        return makeHandle(() => {}, () => {});
      }
      const binding = attachDeponderDrag(controller, el, dragOptions);
      return makeTrackedHandle<DeponderDragOptions>(
        (next) => binding.update(next),
        () => binding.destroy(),
        activeDisposers,
      );
    },

    defaultRubber(rubberOpts: DeponderDefaultRubberOptions): DeponderDefaultRubberHandle {
      if (destroyed) {
        const doc = rootEl.ownerDocument ?? document;
        const inertEl = doc.createElement("div");
        const inertHandle = (() => {}) as DeponderDefaultRubberHandle;
        Object.defineProperty(inertHandle, "element", { value: inertEl, enumerable: true });
        inertHandle.update = () => {};
        inertHandle.destroy = () => {};
        return inertHandle;
      }
      const handle = createDefaultRubber(controller, rubberOpts);
      const origDestroy = handle.destroy;
      const trackedDestroy = (): void => {
        activeDisposers.delete(trackedDestroy);
        origDestroy();
      };
      activeDisposers.add(trackedDestroy);
      handle.destroy = trackedDestroy;
      return handle;
    },

    updatePhysics(nextPhysics: RootPhysicsOptions | DeponderPreset | DeponderPresetName): void {
      if (destroyed) return;
      const resolved = resolveRootPhysics(nextPhysics);
      if (rootPhysicsEqual(currentPhysics, resolved)) {
        return;
      }
      currentPhysics = resolved;
      currentScale = clamp(currentScale, resolved.minScale, resolved.maxScale);
      world.updateEnvironment(resolved, false);
      world.refreshRubberPoses(currentScale);
      completeReduction(world.planetCount > 0 ? true : undefined, true);
    },

    setScale(newScale: number): void {
      if (destroyed) return;
      if (!Number.isFinite(newScale)) {
        throw new RangeError(`scale must be finite, got ${newScale}`);
      }
      const clamped = clamp(newScale, currentPhysics.minScale, currentPhysics.maxScale);
      if (clamped === currentScale) return;
      currentScale = clamped;
      world.refreshRubberPoses(clamped);
      completeReduction(world.planetCount > 0 ? true : undefined, true);
    },

    submitRubberElasticity(elasticity: number): void {
      if (destroyed) return;
      if (!Number.isFinite(elasticity)) {
        throw new RangeError(`elasticity must be finite, got ${elasticity}`);
      }
      world.updateAllRubbersElasticity(elasticity);
      for (const record of rubbersByToken.values()) {
        record.physics = { ...record.physics, elasticity };
      }
      completeReduction(world.rubberCount > 0 ? true : undefined, true);
    },

    setPinned(id: string, pinned: boolean): void {
      if (destroyed) return;
      const existing = world.getPlanetState(id);
      if (existing && existing.pinned === pinned) return;
      world.setBodyPinned(id, pinned);
      const token = activePlanetById.get(id);
      if (token) {
        const record = planetsByToken.get(token);
        if (record) {
          record.physics = { ...record.physics, pinned };
        }
      }
      completeReduction(!pinned && existing !== null ? true : undefined, true);
    },

    setPressed(id: string, pressed: boolean): void {
      if (destroyed) return;
      world.setBodyPressed(id, pressed);
      completeReduction(world.getPlanetState(id) !== null ? true : undefined, true);
    },

    moveTo(id: string, x: number, y: number): void {
      if (destroyed) return;
      if (!Number.isFinite(x) || !Number.isFinite(y)) {
        throw new RangeError(`moveTo coordinates must be finite, got (${x}, ${y})`);
      }
      world.setBodyPosition(id, x, y, currentScale);
      completeReduction(true, true);
    },

    dragBy(id: string, dx: number, dy: number): void {
      if (destroyed) return;
      if (!Number.isFinite(dx) || !Number.isFinite(dy)) {
        throw new RangeError(`dragBy delta must be finite, got (${dx}, ${dy})`);
      }
      if (dx === 0 && dy === 0) return;
      world.offsetBodyPosition(id, dx, dy, currentScale);
      completeReduction(true, true);
    },

    bringToFront(id: string): void {
      if (destroyed) return;
      nextZOrder += 1;
      zOrderByPlanetId.set(id, nextZOrder);
      syncVisualSlots();
    },

    zOrder(id: string): number {
      return zOrderByPlanetId.get(id) ?? 0;
    },

    unfold(): void {
      if (destroyed) return;
      if (world.planetCount === 0 || viewportWidth <= 0 || viewportHeight <= 0) {
        pendingUnfold = true;
        return;
      }
      pendingUnfold = false;
      world.unfold();
      completeReduction(true, true);
    },

    stepFrame,

    syncLayout(): void {
      if (destroyed) return;
      measureViewport();
      syncAllElementLayouts();
    },

    getPlanetIdForElement(el: Element): string | null {
      let cur: Element | null = el;
      while (cur) {
        const token = planetTokenByEl.get(cur);
        if (token) {
          const record = planetsByToken.get(token);
          if (record) return record.id;
        }
        if (cur === rootEl) break;
        cur = cur.parentElement;
      }
      return null;
    },

    getRubberTokenForElement(el: Element): symbol | null {
      let cur: Element | null = el;
      while (cur && cur !== rootEl) {
        const token = rubberTokenByEl.get(cur);
        if (token && rubbersByToken.has(token)) return token;
        cur = cur.parentElement;
      }
      return null;
    },

    destroy(): void {
      if (destroyed) return;
      destroyed = true;
      cancelScheduledFrame();
      setAwakeState(false);
      for (const dispose of Array.from(activeDisposers)) {
        dispose();
      }
      activeDisposers.clear();
      resizeObserver?.disconnect();
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", handleVisibilityChange);
      }
      rootEl.style.isolation = previousIsolation;
      for (const record of planetsByToken.values()) {
        record.el.style.translate = "";
        record.el.style.scale = "";
        record.el.style.zIndex = "";
      }
      for (const record of rubbersByToken.values()) {
        if (!record.onPoseUpdate) {
          record.el.style.translate = "";
          record.el.style.rotate = "";
          record.el.style.scale = "";
          record.el.style.opacity = "";
          record.el.style.pointerEvents = "";
        }
      }
      for (const record of stretchesByToken.values()) {
        record.el.style.scale = "";
        record.el.style.translate = "";
      }
      planetsByToken.clear();
      activePlanetById.clear();
      rubbersByToken.clear();
      activeRubberByKey.clear();
      stretchesByToken.clear();
      zOrderByPlanetId.clear();
    },
  };

  return controller;
}
