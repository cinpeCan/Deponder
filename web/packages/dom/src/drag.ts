import type { DeponderDragOptions, DeponderRootController } from "./types.js";

export interface DragBinding {
  update(options: DeponderDragOptions): void;
  destroy(): void;
}

type WebkitTouchStyle = CSSStyleDeclaration & {
  webkitUserSelect?: string;
  webkitTouchCallout?: string;
};

interface NormalizedDragConfig {
  enabled: boolean;
  planetId: string | undefined;
  bringToFrontOnPress: boolean;
  touchSlop: number;
}

interface PendingState {
  phase: "pending";
  pointerId: number;
  isTouch: boolean;
  useWindowCapture: boolean;
  planetId: string;
  startX: number;
  startY: number;
}

interface DraggingState {
  phase: "dragging";
  pointerId: number;
  isTouch: boolean;
  planetId: string;
  grabOffsetX: number;
  grabOffsetY: number;
  captured: boolean;
}

type DragState = { phase: "idle"; suppressClickUntil: number } | PendingState | DraggingState;

type DragIntent =
  | { type: "down"; pointerId: number; isTouch: boolean; isPrimary: boolean; clientX: number; clientY: number }
  | { type: "move"; pointerId: number; clientX: number; clientY: number }
  | { type: "end"; pointerId?: number; suppressClick: boolean }
  | { type: "click"; event: MouseEvent }
  | { type: "configure"; options: DeponderDragOptions }
  | { type: "destroy" };

const NON_PASSIVE_TOUCH_OPTIONS: AddEventListenerOptions = { passive: false };
const CLICK_SUPPRESSION_MS = 400;

function normalizeConfig(options: DeponderDragOptions): NormalizedDragConfig {
  const rawSlop = options.touchSlop ?? 8;
  return {
    enabled: options.enabled ?? true,
    planetId: options.planetId,
    bringToFrontOnPress: options.bringToFrontOnPress ?? true,
    touchSlop: Number.isFinite(rawSlop) && rawSlop >= 0 ? rawSlop : 8,
  };
}

/**
 * Attaches an MVI pointer drag state machine to a planet element while preserving taps/clicks
 * and protecting active touch drags against in-app WebView scroll/callout interception.
 */
export function attachDeponderDrag(
  controller: DeponderRootController,
  el: HTMLElement,
  initialOptions: DeponderDragOptions = {},
): DragBinding {
  let config = normalizeConfig(initialOptions);
  let destroyed = false;
  let state: DragState = { phase: "idle", suppressClickUntil: 0 };
  let cleanupActive: (() => void) | null = null;

  const style = el.style as WebkitTouchStyle;
  const previousTouchAction = style.touchAction;
  const previousUserSelect = style.userSelect;
  const previousWebkitUserSelect = style.webkitUserSelect;
  const previousWebkitTouchCallout = style.webkitTouchCallout;

  function applyTouchStyles(active: boolean): void {
    if (active) {
      style.touchAction = "none";
      if (!previousUserSelect) style.userSelect = "none";
      if (!previousWebkitUserSelect) style.webkitUserSelect = "none";
      if (!previousWebkitTouchCallout) style.webkitTouchCallout = "none";
    } else {
      style.touchAction = previousTouchAction;
      style.userSelect = previousUserSelect;
      style.webkitUserSelect = previousWebkitUserSelect ?? "";
      style.webkitTouchCallout = previousWebkitTouchCallout ?? "";
    }
  }

  function getCaptureWindow(): Window | null {
    const win = el.ownerDocument?.defaultView;
    return win && typeof win.addEventListener === "function" ? win : null;
  }

  function resolveTargetPlanetId(cfg: NormalizedDragConfig): string | null {
    return cfg.planetId || controller.getPlanetIdForElement(el);
  }

  function toRootCoords(clientX: number, clientY: number): { x: number; y: number } {
    const rootRect = controller.element.getBoundingClientRect();
    return { x: clientX - rootRect.left, y: clientY - rootRect.top };
  }

  function exitToIdle(suppressClick: boolean): DragState {
    const prev = state;
    const idleState: DragState = {
      phase: "idle",
      suppressClickUntil:
        suppressClick && prev.phase === "dragging" ? Date.now() + CLICK_SUPPRESSION_MS : 0,
    };
    state = idleState;
    const cleanup = cleanupActive;
    cleanupActive = null;
    cleanup?.();

    if (prev.phase === "dragging") {
      if (prev.captured && typeof el.releasePointerCapture === "function") {
        try {
          if (typeof el.hasPointerCapture !== "function" || el.hasPointerCapture(prev.pointerId)) {
            el.releasePointerCapture(prev.pointerId);
          }
        } catch {
          // Ignore if browser already released capture.
        }
      }
      controller.setPressed(prev.planetId, false);
    }
    return idleState;
  }

  function attachActiveListeners(isTouch: boolean, win: Window | null): () => void {
    const doc = el.ownerDocument;
    const useWindowCapture = win !== null;
    const target: EventTarget = win ?? el;

    const onWindowMove = (e: Event): void => {
      const pe = e as PointerEvent;
      reduce({ type: "move", pointerId: pe.pointerId, clientX: pe.clientX, clientY: pe.clientY });
    };
    const onWindowUp = (e: Event): void => {
      reduce({ type: "end", pointerId: (e as PointerEvent).pointerId, suppressClick: true });
    };
    const onWindowCancel = (e: Event): void => {
      reduce({ type: "end", pointerId: (e as PointerEvent).pointerId, suppressClick: false });
    };
    const onBlur = (): void => reduce({ type: "end", suppressClick: false });
    const onVisibility = (): void => {
      if (doc?.visibilityState === "hidden") reduce({ type: "end", suppressClick: false });
    };
    const prevent = (e: Event): void => {
      e.preventDefault();
    };

    target.addEventListener("pointermove", onWindowMove, useWindowCapture);
    target.addEventListener("pointerup", onWindowUp, useWindowCapture);
    target.addEventListener("pointercancel", onWindowCancel, useWindowCapture);
    if (win) {
      // Non-capture blur avoids child <button>/<input> focus transitions aborting a drag.
      win.addEventListener("blur", onBlur, false);
      doc?.addEventListener?.("visibilitychange", onVisibility);
    }
    el.addEventListener("dragstart", prevent);
    if (isTouch) {
      el.addEventListener("contextmenu", prevent);
    }

    return () => {
      target.removeEventListener("pointermove", onWindowMove, useWindowCapture);
      target.removeEventListener("pointerup", onWindowUp, useWindowCapture);
      target.removeEventListener("pointercancel", onWindowCancel, useWindowCapture);
      if (win) {
        win.removeEventListener("blur", onBlur, false);
        doc?.removeEventListener?.("visibilitychange", onVisibility);
      }
      el.removeEventListener("dragstart", prevent);
      if (isTouch) {
        el.removeEventListener("contextmenu", prevent);
      }
    };
  }

  function reduce(intent: DragIntent): void {
    switch (intent.type) {
      case "destroy": {
        if (destroyed) return;
        destroyed = true;
        el.removeEventListener("pointerdown", onPointerDown as EventListener);
        el.removeEventListener("touchmove", onTouchMove as EventListener, NON_PASSIVE_TOUCH_OPTIONS);
        el.removeEventListener("click", onClickCapture as EventListener, true);
        if (config.enabled) applyTouchStyles(false);
        exitToIdle(false);
        return;
      }

      case "configure": {
        if (destroyed) return;
        const prevEnabled = config.enabled;
        const nextConfig = normalizeConfig(intent.options);
        const shouldAbort =
          state.phase !== "idle" &&
          (!nextConfig.enabled || resolveTargetPlanetId(nextConfig) !== state.planetId);
        config = nextConfig;
        if (config.enabled !== prevEnabled) applyTouchStyles(config.enabled);
        if (shouldAbort) exitToIdle(false);
        return;
      }

      case "down": {
        if (destroyed || !config.enabled) return;
        if (state.phase !== "idle") {
          if (intent.pointerId === state.pointerId || intent.isPrimary) {
            const idle = exitToIdle(false);
            if (destroyed || !config.enabled || state !== idle) return;
          } else {
            return;
          }
        }
        const targetId = resolveTargetPlanetId(config);
        if (!targetId) return;
        const pt = toRootCoords(intent.clientX, intent.clientY);
        if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return;

        const win = getCaptureWindow();
        state = {
          phase: "pending",
          pointerId: intent.pointerId,
          isTouch: intent.isTouch,
          useWindowCapture: win !== null,
          planetId: targetId,
          startX: pt.x,
          startY: pt.y,
        };
        cleanupActive = attachActiveListeners(intent.isTouch, win);
        return;
      }

      case "move": {
        if (state.phase === "idle" || state.pointerId !== intent.pointerId) return;
        const pt = toRootCoords(intent.clientX, intent.clientY);
        if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return;

        let active: DraggingState;
        if (state.phase === "pending") {
          const pending = state;
          const dx = pt.x - pending.startX;
          const dy = pt.y - pending.startY;
          const dist = Math.hypot(dx, dy);
          if (dist < config.touchSlop) return;

          const body = controller.world.getPlanetState(pending.planetId);
          if (!body) {
            exitToIdle(false);
            return;
          }
          const slopX = dist > 0 ? pending.startX + (dx / dist) * config.touchSlop : pt.x;
          const slopY = dist > 0 ? pending.startY + (dy / dist) * config.touchSlop : pt.y;
          const shouldCapture = !pending.isTouch || !pending.useWindowCapture;

          if (config.bringToFrontOnPress) {
            controller.bringToFront(pending.planetId);
            if (state !== pending) return;
          }

          const draggingState: DraggingState = {
            phase: "dragging",
            pointerId: pending.pointerId,
            isTouch: pending.isTouch,
            planetId: pending.planetId,
            grabOffsetX: body.x - slopX,
            grabOffsetY: body.y - slopY,
            captured: false,
          };
          state = draggingState;

          if (shouldCapture && typeof el.setPointerCapture === "function") {
            draggingState.captured = true;
            try {
              el.setPointerCapture(draggingState.pointerId);
            } catch {
              draggingState.captured = false;
            }
            if (state !== draggingState) return;
          }

          controller.setPressed(draggingState.planetId, true);
          if (state !== draggingState) return;
          active = draggingState;
        } else {
          active = state;
        }

        const nextX = pt.x + active.grabOffsetX;
        const nextY = pt.y + active.grabOffsetY;
        if (Number.isFinite(nextX) && Number.isFinite(nextY)) {
          controller.moveTo(active.planetId, nextX, nextY);
        }
        return;
      }

      case "end": {
        if (state.phase === "idle") return;
        if (intent.pointerId !== undefined && state.pointerId !== intent.pointerId) return;
        exitToIdle(intent.suppressClick);
        return;
      }

      case "click": {
        if (state.phase !== "idle" || state.suppressClickUntil === 0 || intent.event.detail === 0) {
          return;
        }
        const withinWindow = Date.now() <= state.suppressClickUntil;
        state = { phase: "idle", suppressClickUntil: 0 };
        if (!withinWindow) return;
        intent.event.preventDefault();
        intent.event.stopImmediatePropagation?.();
        intent.event.stopPropagation();
        return;
      }
    }
  }

  function onPointerDown(e: PointerEvent): void {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    reduce({
      type: "down",
      pointerId: e.pointerId,
      isTouch: e.pointerType === "touch",
      isPrimary: e.isPrimary === true,
      clientX: e.clientX,
      clientY: e.clientY,
    });
  }

  function onTouchMove(e: TouchEvent): void {
    // Only block default scrolling once touchSlop is crossed so minor tap jitter on iOS still fires click.
    if (state.phase === "dragging" && state.isTouch && e.cancelable) {
      e.preventDefault();
    }
  }

  function onClickCapture(e: MouseEvent): void {
    reduce({ type: "click", event: e });
  }

  if (config.enabled) applyTouchStyles(true);
  el.addEventListener("pointerdown", onPointerDown as EventListener);
  el.addEventListener("touchmove", onTouchMove as EventListener, NON_PASSIVE_TOUCH_OPTIONS);
  el.addEventListener("click", onClickCapture as EventListener, true);

  return {
    update: (nextOptions) => reduce({ type: "configure", options: nextOptions }),
    destroy: () => reduce({ type: "destroy" }),
  };
}
