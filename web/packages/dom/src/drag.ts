import type { DeponderDragOptions, DeponderRootController } from "./types.js";

export interface DragBinding {
  update(options: DeponderDragOptions): void;
  destroy(): void;
}

export function attachDeponderDrag(
  controller: DeponderRootController,
  el: HTMLElement,
  initialOptions: DeponderDragOptions = {},
): DragBinding {
  let enabled = initialOptions.enabled ?? true;
  let explicitPlanetId = initialOptions.planetId;
  let bringToFrontOnPress = initialOptions.bringToFrontOnPress ?? true;
  let touchSlop = initialOptions.touchSlop ?? 8;

  let activePointerId: number | null = null;
  let activePlanetId: string | null = null;
  let startX = 0;
  let startY = 0;
  let dragging = false;
  let grabOffsetX = 0;
  let grabOffsetY = 0;
  let suppressNextClick = false;
  let suppressClickTimer: ReturnType<typeof setTimeout> | null = null;
  let moveTarget: EventTarget | null = null;

  const previousTouchAction = el.style.touchAction;

  function applyTouchAction(): void {
    el.style.touchAction = enabled ? "none" : previousTouchAction;
  }

  function clearSuppressClickTimer(): void {
    if (suppressClickTimer !== null) {
      clearTimeout(suppressClickTimer);
      suppressClickTimer = null;
    }
  }

  function detachMoveListeners(): void {
    if (!moveTarget) return;
    moveTarget.removeEventListener("pointermove", onPointerMove as EventListener);
    moveTarget.removeEventListener("pointerup", onPointerUpOrCancel as EventListener);
    moveTarget.removeEventListener("pointercancel", onPointerUpOrCancel as EventListener);
    moveTarget = null;
  }

  function resolveTargetPlanetId(): string | null {
    if (explicitPlanetId) return explicitPlanetId;
    return controller.getPlanetIdForElement(el);
  }

  function toRootCoords(clientX: number, clientY: number): { x: number; y: number } {
    const rootRect = controller.element.getBoundingClientRect();
    return {
      x: clientX - rootRect.left,
      y: clientY - rootRect.top,
    };
  }

  function finishPointer(_e?: PointerEvent): void {
    detachMoveListeners();
    if (activePointerId !== null && dragging) {
      if (typeof el.releasePointerCapture === "function") {
        try {
          if (typeof el.hasPointerCapture !== "function" || el.hasPointerCapture(activePointerId)) {
            el.releasePointerCapture(activePointerId);
          }
        } catch {
          // Ignore if capture already released by browser.
        }
      }
      if (activePlanetId) {
        controller.setPressed(activePlanetId, false);
      }
      suppressNextClick = true;
      clearSuppressClickTimer();
      suppressClickTimer = setTimeout(() => {
        suppressNextClick = false;
        suppressClickTimer = null;
      }, 0);
    }
    activePointerId = null;
    activePlanetId = null;
    dragging = false;
    grabOffsetX = 0;
    grabOffsetY = 0;
  }

  function onPointerDown(e: PointerEvent): void {
    if (!enabled) return;
    if (activePointerId !== null) return;
    if (e.button !== 0 && e.pointerType === "mouse") return;
    const targetId = resolveTargetPlanetId();
    if (!targetId) return;

    // Reset any stale suppression before starting a new gesture.
    clearSuppressClickTimer();
    suppressNextClick = false;
    detachMoveListeners();

    const pt = toRootCoords(e.clientX, e.clientY);
    activePointerId = e.pointerId;
    activePlanetId = targetId;
    startX = pt.x;
    startY = pt.y;
    dragging = false;
    grabOffsetX = 0;
    grabOffsetY = 0;

    // Defer setPointerCapture until touchSlop is exceeded so taps on inner <button>/<a>
    // elements never get retargeted to the outer drag container.
    const win = el.ownerDocument?.defaultView;
    const target: EventTarget =
      win && typeof win.addEventListener === "function" ? win : el;
    moveTarget = target;
    target.addEventListener("pointermove", onPointerMove as EventListener);
    target.addEventListener("pointerup", onPointerUpOrCancel as EventListener);
    target.addEventListener("pointercancel", onPointerUpOrCancel as EventListener);
  }

  function onPointerMove(e: PointerEvent): void {
    if (!enabled || activePointerId !== e.pointerId || !activePlanetId) return;
    const pt = toRootCoords(e.clientX, e.clientY);
    const totalDx = pt.x - startX;
    const totalDy = pt.y - startY;
    const dist = Math.hypot(totalDx, totalDy);

    if (!dragging) {
      if (dist < touchSlop) return;
      dragging = true;
      if (typeof el.setPointerCapture === "function") {
        try {
          el.setPointerCapture(e.pointerId);
        } catch {
          // Ignore in synthetic test environments.
        }
      }
      if (bringToFrontOnPress) {
        controller.bringToFront(activePlanetId);
      }
      controller.setPressed(activePlanetId, true);

      let slopAdjustedX = pt.x;
      let slopAdjustedY = pt.y;
      if (dist > 0) {
        const step = Math.min(dist, touchSlop);
        slopAdjustedX = startX + (totalDx / dist) * step;
        slopAdjustedY = startY + (totalDy / dist) * step;
      }
      const body = controller.world.getPlanetState(activePlanetId);
      if (body) {
        grabOffsetX = body.x - slopAdjustedX;
        grabOffsetY = body.y - slopAdjustedY;
      }
    }

    controller.moveTo(activePlanetId, pt.x + grabOffsetX, pt.y + grabOffsetY);
  }

  function onPointerUpOrCancel(e: PointerEvent): void {
    if (activePointerId !== e.pointerId) return;
    finishPointer(e);
  }

  function onLostPointerCapture(e: PointerEvent): void {
    if (activePointerId === e.pointerId && dragging) {
      finishPointer(e);
    }
  }

  function onClickCapture(e: MouseEvent): void {
    if (!suppressNextClick) return;
    clearSuppressClickTimer();
    suppressNextClick = false;
    e.preventDefault();
    e.stopPropagation();
  }

  applyTouchAction();
  el.addEventListener("pointerdown", onPointerDown as EventListener);
  el.addEventListener("lostpointercapture", onLostPointerCapture as EventListener);
  el.addEventListener("click", onClickCapture as EventListener, true);

  return {
    update(nextOptions: DeponderDragOptions): void {
      const nextEnabled = nextOptions.enabled ?? true;
      if (!nextEnabled && activePointerId !== null) {
        finishPointer();
      }
      enabled = nextEnabled;
      explicitPlanetId = nextOptions.planetId;
      bringToFrontOnPress = nextOptions.bringToFrontOnPress ?? true;
      touchSlop = nextOptions.touchSlop ?? 8;
      applyTouchAction();
    },
    destroy(): void {
      finishPointer();
      clearSuppressClickTimer();
      suppressNextClick = false;
      el.style.touchAction = previousTouchAction;
      el.removeEventListener("pointerdown", onPointerDown as EventListener);
      el.removeEventListener("lostpointercapture", onLostPointerCapture as EventListener);
      el.removeEventListener("click", onClickCapture as EventListener, true);
    },
  };
}
