import test from "node:test";
import assert from "node:assert/strict";
import {
  DeponderPresets,
  DeponderRubberGeometryMath,
  DeponderRubberInsets,
  DeponderStretchMath,
  deponderRoot,
} from "@cinpecan/deponder-dom";

class MockStyle {
  translate = "";
  scale = "";
  rotate = "";
  transform = "scale(1.05)";
  opacity = "";
  pointerEvents = "";
  zIndex = "";
  touchAction = "";
  isolation = "";
  userSelect = "";
  webkitUserSelect = "";
  webkitTouchCallout = "";
  transformOrigin = "";
  width = "";
  height = "";
  backgroundColor = "";
  color = "";
  fontSize = "";
  padding = "";
  borderRadius = "";
  display = "";
  position = "";
  left = "";
  top = "";
  overflow = "";
  whiteSpace = "";
  fontWeight = "";
  lineHeight = "";
}

type ListenerEntry = { fn: (e: unknown) => void; capture: boolean; passive?: boolean };
type ListenerOptions = boolean | { capture?: boolean; passive?: boolean };

function normalizeCaptureOption(options: ListenerOptions): boolean {
  return typeof options === "boolean" ? options : Boolean(options?.capture);
}

class MockEventTarget {
  readonly listeners = new Map<string, ListenerEntry[]>();

  addEventListener(type: string, fn: (e: unknown) => void, options: ListenerOptions = false): void {
    const capture = normalizeCaptureOption(options);
    const passive = typeof options === "object" && options !== null ? options.passive : undefined;
    const list = this.listeners.get(type) ?? [];
    list.push({ fn, capture, passive });
    this.listeners.set(type, list);
  }

  removeEventListener(type: string, fn: (e: unknown) => void, options: ListenerOptions = false): void {
    const capture = normalizeCaptureOption(options);
    const list = this.listeners.get(type);
    if (!list) return;
    this.listeners.set(
      type,
      list.filter((entry) => entry.fn !== fn || entry.capture !== capture),
    );
  }

  dispatchMockEvent(type: string, event: Record<string, unknown>, captureOnly = false): void {
    const raw = Array.from(this.listeners.get(type) ?? []);
    const ordered = captureOnly
      ? raw.filter((entry) => entry.capture)
      : [...raw.filter((entry) => entry.capture), ...raw.filter((entry) => !entry.capture)];
    let stoppedImmediate = false;
    const origStopImmediate =
      typeof event.stopImmediatePropagation === "function"
        ? (event.stopImmediatePropagation as () => void)
        : null;
    event.stopImmediatePropagation = () => {
      stoppedImmediate = true;
      origStopImmediate?.();
    };
    for (const entry of ordered) {
      entry.fn(event);
      if (stoppedImmediate) break;
    }
  }
}

class MockElement extends MockEventTarget {
  readonly style = new MockStyle();
  readonly attributes = new Map<string, string>();
  readonly children: MockElement[] = [];
  parentElement: MockElement | null = null;
  offsetParent: MockElement | null = null;
  offsetLeft: number;
  offsetTop: number;
  offsetWidth: number;
  offsetHeight: number;
  clientLeft = 0;
  clientTop = 0;
  clientWidth: number;
  clientHeight: number;
  scrollLeft = 0;
  scrollTop = 0;
  className = "";
  tagName = "DIV";
  firstElementChild: MockElement | null = null;
  readonly ownerDocument: MockDocument;

  private _textContent = "";
  textSetCount = 0;
  captureCount = 0;
  releaseCount = 0;
  readonly activeCaptures = new Set<number>();

  constructor(
    doc: MockDocument,
    rect: { left?: number; top?: number; width?: number; height?: number } = {},
  ) {
    super();
    this.ownerDocument = doc;
    this.offsetLeft = rect.left ?? 0;
    this.offsetTop = rect.top ?? 0;
    this.offsetWidth = rect.width ?? 0;
    this.offsetHeight = rect.height ?? 0;
    this.clientWidth = this.offsetWidth;
    this.clientHeight = this.offsetHeight;
  }

  get textContent(): string {
    return this._textContent;
  }

  set textContent(value: string) {
    this.textSetCount += 1;
    this._textContent = value;
  }

  appendChild(child: MockElement): MockElement {
    child.parentElement = this;
    if (!child.offsetParent) child.offsetParent = this;
    this.children.push(child);
    if (!this.firstElementChild) this.firstElementChild = child;
    return child;
  }

  remove(): void {
    if (!this.parentElement) return;
    const idx = this.parentElement.children.indexOf(this);
    if (idx >= 0) this.parentElement.children.splice(idx, 1);
    this.parentElement = null;
  }

  setAttribute(k: string, v: string): void {
    this.attributes.set(k, v);
  }

  getAttribute(k: string): string | null {
    return this.attributes.get(k) ?? null;
  }

  setPointerCapture(pointerId: number): void {
    this.captureCount += 1;
    this.activeCaptures.add(pointerId);
  }

  releasePointerCapture(pointerId: number): void {
    if (this.activeCaptures.delete(pointerId)) {
      this.releaseCount += 1;
    }
  }

  hasPointerCapture(pointerId: number): boolean {
    return this.activeCaptures.has(pointerId);
  }

  getBoundingClientRect(): { left: number; top: number; width: number; height: number } {
    return {
      left: this.offsetLeft,
      top: this.offsetTop,
      width: this.offsetWidth,
      height: this.offsetHeight,
    };
  }
}

class MockDocument extends MockEventTarget {
  defaultView: MockEventTarget | null = null;
  visibilityState = "visible";

  createElement(_tag: string): MockElement {
    return new MockElement(this);
  }
  createElementNS(_ns: string, _tag: string): MockElement {
    return new MockElement(this);
  }
}

test("DeponderStretchMath and DeponderRubberGeometryMath match Swift/Compose math", () => {
  assert.equal(DeponderStretchMath.computeStretchScaleX(120, 40, 1.5), 2);
  assert.equal(DeponderStretchMath.computeChildStretchCenterAlignTx(100, 10, 20), 30);

  assert.equal(
    DeponderRubberGeometryMath.isEndArrowEnabled("end", DeponderRubberInsets.Default),
    true,
  );
  assert.equal(
    DeponderRubberGeometryMath.isEndArrowEnabled("end", DeponderRubberInsets.None),
    false,
  );
  assert.equal(
    DeponderRubberGeometryMath.computeArrowScale(10, 10, true, true),
    0.5,
  );
  assert.equal(
    DeponderRubberGeometryMath.computeArrowStemInset(10, 13.5, 2, true),
    7.5,
  );
  assert.equal(
    DeponderRubberGeometryMath.computeArrowStemInset(10, 13.5, 2, false),
    10,
  );
});

test("deponderRoot establishes isolated stacking context, updates CSS translate without clobbering transform, and sleeps", () => {
  const doc = new MockDocument();
  const rootEl = new MockElement(doc, { left: 0, top: 0, width: 800, height: 600 });
  const coreEl = new MockElement(doc, { left: 340, top: 270, width: 120, height: 60 });
  const uiEl = new MockElement(doc, { left: 350, top: 275, width: 100, height: 50 });
  const lineEl = new MockElement(doc, { left: 380, top: 299, width: 40, height: 2 });
  rootEl.appendChild(lineEl);
  rootEl.appendChild(coreEl);
  rootEl.appendChild(uiEl);

  const wakeHistory: boolean[] = [];
  const ctrl = deponderRoot(rootEl as unknown as HTMLElement, {
    physics: DeponderPresets.balanced,
    autoStart: false,
    onWakeChange: (awake) => wakeHistory.push(awake),
  });

  assert.equal(rootEl.style.isolation, "isolate");

  ctrl.planet(coreEl as unknown as HTMLElement, { id: "core", physics: { pinned: true } });
  ctrl.planet(uiEl as unknown as HTMLElement, { id: "ui" });
  ctrl.rubber(lineEl as unknown as HTMLElement, {
    startId: "core",
    endId: "ui",
    physics: { naturalLengthDp: 180 },
  });
  ctrl.stretch(lineEl as unknown as HTMLElement);
  ctrl.unfold();

  assert.equal(ctrl.isAwake, true);

  let settled = false;
  for (let i = 0; i < 600; i += 1) {
    if (!ctrl.stepFrame(0.016)) {
      settled = true;
      break;
    }
  }
  assert.equal(settled, true);
  assert.equal(ctrl.isAwake, false);
  assert.equal(wakeHistory[0], true);
  assert.equal(wakeHistory[wakeHistory.length - 1], false);

  assert.equal(uiEl.style.transform, "scale(1.05)");
  assert.notEqual(uiEl.style.translate, "");
  assert.equal(lineEl.style.opacity, "1");
  assert.notEqual(lineEl.style.rotate, "");

  ctrl.destroy();
  assert.equal(uiEl.style.translate, "");
  assert.equal(rootEl.style.isolation, "");
});

test("deponderDrag defers pointer capture until touchSlop, preserves taps, and auto-resets click suppression", () => {
  let now = 10_000;
  const origNow = Date.now;
  Date.now = () => now;

  try {
    const doc = new MockDocument();
    const rootEl = new MockElement(doc, { left: 0, top: 0, width: 800, height: 600 });
    const nodeEl = new MockElement(doc, { left: 350, top: 275, width: 100, height: 50 });
    rootEl.appendChild(nodeEl);

    let bubbleClickCount = 0;
    nodeEl.addEventListener("click", () => {
      bubbleClickCount += 1;
    });

    const dispatchClick = (detail: number): boolean => {
      let prevented = false;
      nodeEl.dispatchMockEvent("click", {
        detail,
        preventDefault: () => {
          prevented = true;
        },
        stopPropagation: () => {},
      });
      return prevented;
    };

    const ctrl = deponderRoot(rootEl as unknown as HTMLElement, { autoStart: false });
    ctrl.planet(nodeEl as unknown as HTMLElement, { id: "node" });
    ctrl.drag(nodeEl as unknown as HTMLElement, { touchSlop: 8 });
    assert.equal(nodeEl.style.touchAction, "none");
    assert.equal(nodeEl.listeners.get("touchmove")?.[0]?.passive, false);

    const startX = ctrl.world.getPlanetState("node")!.x;

    // Non-left mouse button is ignored.
    nodeEl.dispatchMockEvent("pointerdown", { pointerId: 99, button: 2, pointerType: "mouse", clientX: 400, clientY: 300 });
    nodeEl.dispatchMockEvent("pointermove", { pointerId: 99, clientX: 460, clientY: 340 });
    assert.equal(nodeEl.captureCount, 0);
    assert.equal(ctrl.world.getPlanetState("node")!.x, startX);

    // Tap (< touchSlop): must NOT capture pointer, move planet, or suppress click.
    nodeEl.dispatchMockEvent("pointerdown", { pointerId: 1, button: 0, pointerType: "mouse", clientX: 400, clientY: 300 });
    nodeEl.dispatchMockEvent("pointermove", { pointerId: 1, clientX: 403, clientY: 302 });
    assert.equal(nodeEl.captureCount, 0);
    nodeEl.dispatchMockEvent("pointerup", { pointerId: 1, clientX: 403, clientY: 302 });
    assert.equal(nodeEl.releaseCount, 0);

    assert.equal(dispatchClick(1), false);
    assert.equal(bubbleClickCount, 1);
    assert.equal(ctrl.world.getPlanetState("node")!.x, startX);

    // Real drag (>= touchSlop): captures pointer once threshold crossed, moves planet, suppresses
    // trailing click including same-element bubble listeners, and resets single-shot immediately.
    nodeEl.dispatchMockEvent("pointerdown", { pointerId: 2, button: 0, pointerType: "mouse", clientX: 400, clientY: 300 });
    assert.equal(nodeEl.captureCount, 0);
    nodeEl.dispatchMockEvent("pointermove", { pointerId: 2, clientX: 460, clientY: 340 });
    assert.equal(nodeEl.captureCount, 1);
    nodeEl.dispatchMockEvent("pointerup", { pointerId: 2, clientX: 460, clientY: 340 });
    assert.equal(nodeEl.releaseCount, 1);

    now += 20;
    assert.equal(dispatchClick(1), true);
    assert.equal(bubbleClickCount, 1);
    // Single-shot reset: second detail:1 click inside the same 400ms window is NOT suppressed.
    now += 10;
    assert.equal(dispatchClick(1), false);
    assert.equal(bubbleClickCount, 2);
    assert.ok(ctrl.world.getPlanetState("node")!.x > startX + 30);
    assert.ok(ctrl.zOrder("node") > 0);

    // Keyboard Enter click (detail: 0) right after drag is NEVER swallowed and does not consume
    // the window, so a delayed mobile pointer click (detail: 1) within 400ms IS still suppressed.
    now = 11_000;
    nodeEl.dispatchMockEvent("pointerdown", { pointerId: 3, button: 0, pointerType: "mouse", clientX: 460, clientY: 340 });
    nodeEl.dispatchMockEvent("pointermove", { pointerId: 3, clientX: 500, clientY: 360 });
    nodeEl.dispatchMockEvent("pointerup", { pointerId: 3, clientX: 500, clientY: 360 });
    now = 11_010;
    assert.equal(dispatchClick(0), false);
    assert.equal(bubbleClickCount, 3);
    now = 11_200;
    assert.equal(dispatchClick(1), true);
    assert.equal(bubbleClickCount, 3);

    // Expiry: after > 400ms with no click, suppression expires cleanly.
    now = 12_000;
    nodeEl.dispatchMockEvent("pointerdown", { pointerId: 4, button: 0, pointerType: "mouse", clientX: 500, clientY: 360 });
    nodeEl.dispatchMockEvent("pointermove", { pointerId: 4, clientX: 530, clientY: 380 });
    nodeEl.dispatchMockEvent("pointerup", { pointerId: 4, clientX: 530, clientY: 380 });
    now = 12_401;
    assert.equal(dispatchClick(1), false);
    assert.equal(bubbleClickCount, 4);

    // Rapid drag -> tap clears pending suppression window so the tap's click is preserved.
    now = 13_000;
    nodeEl.dispatchMockEvent("pointerdown", { pointerId: 5, button: 0, pointerType: "mouse", clientX: 530, clientY: 380 });
    nodeEl.dispatchMockEvent("pointermove", { pointerId: 5, clientX: 560, clientY: 400 });
    nodeEl.dispatchMockEvent("pointerup", { pointerId: 5, clientX: 560, clientY: 400 });
    now = 13_050;
    nodeEl.dispatchMockEvent("pointerdown", { pointerId: 6, button: 0, pointerType: "mouse", clientX: 560, clientY: 400 });
    nodeEl.dispatchMockEvent("pointerup", { pointerId: 6, clientX: 560, clientY: 400 });
    now = 13_060;
    assert.equal(dispatchClick(1), false);
    assert.equal(bubbleClickCount, 5);

    ctrl.destroy();
  } finally {
    Date.now = origNow;
  }
});

test("value-equal updates and defaultRubber no-op updates do not wake idle world or rewrite DOM text", () => {
  const doc = new MockDocument();
  const rootEl = new MockElement(doc, { left: 0, top: 0, width: 800, height: 600 });
  const aEl = new MockElement(doc, { left: 300, top: 270, width: 100, height: 50 });
  const bEl = new MockElement(doc, { left: 480, top: 270, width: 100, height: 50 });
  rootEl.appendChild(aEl);
  rootEl.appendChild(bEl);

  const ctrl = deponderRoot(rootEl as unknown as HTMLElement, {
    physics: DeponderPresets.balanced,
    autoStart: false,
  });

  const pA = ctrl.planet(aEl as unknown as HTMLElement, { id: "a", physics: { pinned: true } });
  ctrl.planet(bEl as unknown as HTMLElement, { id: "b" });
  const defRubber = ctrl.defaultRubber({
    startId: "a",
    endId: "b",
    label: "drives",
    arrowMode: "end",
  });

  assert.equal(defRubber.element.getAttribute("data-deponder-internal"), "");
  const labelEl = (defRubber.element as unknown as MockElement).children[3];
  const initialSetCount = labelEl.textSetCount;
  assert.equal(initialSetCount, 1);

  for (let i = 0; i < 600; i += 1) {
    if (!ctrl.stepFrame(0.016)) break;
  }
  assert.equal(ctrl.isAwake, false);

  // Equivalent inline objects must remain pure no-ops.
  ctrl.updatePhysics({
    airDamping: DeponderPresets.balanced.airDamping,
    wallRepulsionDp: DeponderPresets.balanced.wallRepulsionDp,
  });
  pA.update({ id: "a", physics: { pinned: true } });
  defRubber.update({
    startId: "a",
    endId: "b",
    label: "drives",
    arrowMode: "end",
  });

  assert.equal(ctrl.isAwake, false);
  assert.equal(labelEl.textSetCount, initialSetCount);

  ctrl.destroy();
});

test("duplicate registration is atomic and rubber destroy cleans up stretch children", () => {
  const doc = new MockDocument();
  const rootEl = new MockElement(doc, { left: 0, top: 0, width: 800, height: 600 });
  const aEl = new MockElement(doc, { left: 260, top: 270, width: 80, height: 40 });
  const bEl = new MockElement(doc, { left: 480, top: 270, width: 80, height: 40 });
  const dupEl = new MockElement(doc, { left: 100, top: 100, width: 80, height: 40 });
  const rubberEl = new MockElement(doc, { left: 360, top: 280, width: 80, height: 20 });
  const childLineEl = new MockElement(doc, { left: 20, top: 9, width: 40, height: 2 });
  rubberEl.appendChild(childLineEl);
  rootEl.appendChild(rubberEl);
  rootEl.appendChild(aEl);
  rootEl.appendChild(bEl);
  rootEl.appendChild(dupEl);

  const ctrl = deponderRoot(rootEl as unknown as HTMLElement, { autoStart: false });
  const hA = ctrl.planet(aEl as unknown as HTMLElement, { id: "a", physics: { pinned: true } });
  const hB = ctrl.planet(bEl as unknown as HTMLElement, { id: "b", physics: { pinned: true } });
  const hR = ctrl.rubber(rubberEl as unknown as HTMLElement, {
    startId: "a",
    endId: "b",
    physics: { naturalLengthDp: 200 },
  });
  ctrl.stretch(childLineEl as unknown as HTMLElement);

  assert.throws(() => ctrl.planet(dupEl as unknown as HTMLElement, { id: "a" }));
  assert.throws(() =>
    ctrl.rubber(dupEl as unknown as HTMLElement, { startId: "b", endId: "a" }),
  );
  assert.equal(ctrl.world.planetCount, 2);
  assert.equal(ctrl.world.rubberCount, 1);

  ctrl.stepFrame(0.016);
  assert.notEqual(childLineEl.style.scale, "");

  hR.destroy();
  assert.equal(childLineEl.style.scale, "");
  assert.equal(childLineEl.style.translate, "");
  assert.equal(ctrl.world.rubberCount, 0);

  hA.destroy();
  hB.destroy();
  assert.equal(ctrl.world.planetCount, 0);
  ctrl.destroy();
});

test("pre-registration unfold defers until stepFrame so full synchronously registered graph unfolds cleanly", () => {
  const doc = new MockDocument();
  const rootEl = new MockElement(doc, { left: 0, top: 0, width: 800, height: 600 });
  const coreEl = new MockElement(doc, { left: 360, top: 280, width: 80, height: 40 });
  const uiEl = new MockElement(doc, { left: 360, top: 280, width: 80, height: 40 });
  const leafEl = new MockElement(doc, { left: 360, top: 280, width: 80, height: 40 });
  rootEl.appendChild(coreEl);
  rootEl.appendChild(uiEl);
  rootEl.appendChild(leafEl);

  const ctrl = deponderRoot(rootEl as unknown as HTMLElement, { autoStart: false });
  // Triggered on initial mount before child planets/rubbers are attached (mirrors React mount commit).
  ctrl.unfold();

  ctrl.planet(coreEl as unknown as HTMLElement, { id: "core", physics: { pinned: true } });
  ctrl.planet(uiEl as unknown as HTMLElement, { id: "ui" });
  ctrl.planet(leafEl as unknown as HTMLElement, { id: "leaf" });
  ctrl.defaultRubber({ startId: "core", endId: "ui", physics: { naturalLengthDp: 140 } });
  ctrl.defaultRubber({ startId: "ui", endId: "leaf", physics: { naturalLengthDp: 140 } });

  assert.equal(ctrl.isAwake, true);

  let settled = false;
  for (let i = 0; i < 600; i += 1) {
    if (!ctrl.stepFrame(0.016)) {
      settled = true;
      break;
    }
  }
  assert.equal(settled, true);
  assert.equal(ctrl.isAwake, false);

  const core = ctrl.world.getPlanetState("core")!;
  const ui = ctrl.world.getPlanetState("ui")!;
  const leaf = ctrl.world.getPlanetState("leaf")!;
  assert.ok(Math.abs(core.x - 400) < 1e-2 && Math.abs(core.y - 300) < 1e-2);
  assert.ok(Math.hypot(ui.x - core.x, ui.y - core.y) > 80);
  assert.ok(Math.hypot(leaf.x - ui.x, leaf.y - ui.y) > 80);

  ctrl.destroy();
});

test("bottom-up stretch-before-rubber mount, multi-touch guard, destroy cascade, and atomic defaultRubber update", () => {
  const observedCallbacks = new Map<unknown, Set<() => void>>();
  let observerCount = 0;
  const PrevResizeObserver = globalThis.ResizeObserver;
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = class MockResizeObserver {
    private readonly cb: (entries: Array<{ target: unknown }>) => void;
    private readonly targets = new Set<unknown>();
    constructor(cb: (entries: Array<{ target: unknown }>) => void) {
      this.cb = cb;
      observerCount += 1;
    }
    observe(target: unknown): void {
      this.targets.add(target);
      if (!observedCallbacks.has(target)) {
        observedCallbacks.set(target, new Set());
      }
      observedCallbacks.get(target)!.add(() => this.cb([{ target }]));
    }
    unobserve(target: unknown): void {
      this.targets.delete(target);
    }
    disconnect(): void {
      this.targets.clear();
    }
  };

  try {
    const doc = new MockDocument();
    const rootEl = new MockElement(doc, { left: 0, top: 0, width: 800, height: 600 });
    const aEl = new MockElement(doc, { left: 160, top: 280, width: 80, height: 40 });
    const bEl = new MockElement(doc, { left: 560, top: 280, width: 80, height: 40 });
    const cEl = new MockElement(doc, { left: 360, top: 440, width: 80, height: 40 });
    const rubberEl = new MockElement(doc, { left: 360, top: 290, width: 80, height: 20 });
    const bcRubberEl = new MockElement(doc, { left: 460, top: 360, width: 80, height: 20 });
    const innerLine = new MockElement(doc, { left: 20, top: 9, width: 40, height: 2 });
    rubberEl.appendChild(innerLine);
    rootEl.appendChild(rubberEl);
    rootEl.appendChild(bcRubberEl);
    rootEl.appendChild(aEl);
    rootEl.appendChild(bEl);
    rootEl.appendChild(cEl);

    const ctrl = deponderRoot(rootEl as unknown as HTMLElement, { autoStart: false });
    ctrl.planet(aEl as unknown as HTMLElement, { id: "a", physics: { pinned: true } });
    ctrl.planet(bEl as unknown as HTMLElement, { id: "b", physics: { pinned: true } });
    ctrl.planet(cEl as unknown as HTMLElement, { id: "c", physics: { pinned: true } });

    // Mount child stretch BEFORE parent rubber (mirrors React child-before-parent effect order).
    ctrl.stretch(innerLine as unknown as HTMLElement);
    ctrl.rubber(rubberEl as unknown as HTMLElement, { startId: "a", endId: "b" });
    ctrl.rubber(bcRubberEl as unknown as HTMLElement, { startId: "b", endId: "c" });
    ctrl.stepFrame(0.016);
    assert.notEqual(innerLine.style.scale, "");

    // Multi-touch guard & programmatic disable releasing pointer capture.
    const dragH = ctrl.drag(bEl as unknown as HTMLElement, { touchSlop: 8 });
    bEl.dispatchMockEvent("pointerdown", { pointerId: 10, button: 0, pointerType: "touch", clientX: 600, clientY: 300 });
    bEl.dispatchMockEvent("pointermove", { pointerId: 10, clientX: 620, clientY: 300 });
    assert.equal(bEl.captureCount, 1);
    // Second finger must not hijack active drag.
    bEl.dispatchMockEvent("pointerdown", { pointerId: 11, button: 0, pointerType: "touch", clientX: 610, clientY: 310 });
    bEl.dispatchMockEvent("pointermove", { pointerId: 11, clientX: 700, clientY: 300 });
    assert.ok(Math.abs(ctrl.world.getPlanetState("b")!.x - 620) < 15);
    // Disabling drag mid-gesture releases pointer capture and un-presses body.
    dragH.update({ enabled: false });
    assert.equal(bEl.releaseCount, 1);
    assert.equal(ctrl.world.getPlanetState("b")!.isPressed, false);

    // 0-thickness defaultRubber hides stem and atomic update rolls back on duplicate edge error.
    const defA = ctrl.defaultRubber({
      startId: "a",
      endId: "c",
      label: "ok",
      style: { lineThickness: 0 },
    });
    const containerA = defA.element as unknown as MockElement;
    assert.equal(containerA.children[0].style.display, "none");
    assert.throws(() => defA.update({ startId: "b", endId: "c", label: "should-rollback" }));
    assert.equal(containerA.children[3].textContent, "ok");

    // Controller destroy cascades to all tracked handles and ignores post-destroy mutations.
    ctrl.destroy();
    assert.equal(containerA.parentElement, null);
    assert.equal(observerCount >= 1, true);
    assert.doesNotThrow(() => {
      ctrl.moveTo("a", 10, 10);
      ctrl.unfold();
      const inertPlanet = ctrl.planet(aEl as unknown as HTMLElement, { id: "after" });
      inertPlanet.update({ id: "after2" });
      inertPlanet.destroy();
    });
  } finally {
    (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = PrevResizeObserver;
  }
});

test("root container resize refreshes centered planet base origins without manual syncLayout", () => {
  const observedCallbacks = new Map<unknown, Set<() => void>>();
  const PrevResizeObserver = globalThis.ResizeObserver;
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = class MockResizeObserver {
    private readonly cb: (entries: Array<{ target: unknown }>) => void;
    constructor(cb: (entries: Array<{ target: unknown }>) => void) {
      this.cb = cb;
    }
    observe(target: unknown): void {
      if (!observedCallbacks.has(target)) {
        observedCallbacks.set(target, new Set());
      }
      observedCallbacks.get(target)!.add(() => this.cb([{ target }]));
    }
    unobserve(): void {}
    disconnect(): void {}
  };

  try {
    const doc = new MockDocument();
    const rootEl = new MockElement(doc, { left: 0, top: 0, width: 800, height: 600 });
    const planetEl = new MockElement(doc, { left: 360, top: 280, width: 80, height: 40 });
    rootEl.appendChild(planetEl);

    const ctrl = deponderRoot(rootEl as unknown as HTMLElement, { autoStart: false });
    ctrl.planet(planetEl as unknown as HTMLElement, { id: "a", physics: { pinned: true } });
    ctrl.stepFrame(0.016);
    assert.equal(planetEl.style.translate, "");

    rootEl.offsetWidth = 600;
    rootEl.clientWidth = 600;
    planetEl.offsetLeft = 260;

    for (const cb of observedCallbacks.get(rootEl) ?? []) {
      cb();
    }

    assert.equal(planetEl.style.translate, "100px 0px 0px");
    ctrl.destroy();
  } finally {
    (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = PrevResizeObserver;
  }
});

test("deponderDrag MVI resilience: touchmove gating, window capture, blur/visibility, stale recovery, and zero listener leaks", () => {
  const doc = new MockDocument();
  const mockWin = new MockEventTarget();
  doc.defaultView = mockWin;

  const rootEl = new MockElement(doc, { left: 0, top: 0, width: 800, height: 600 });
  const nodeEl = new MockElement(doc, { left: 350, top: 275, width: 100, height: 50 });
  nodeEl.style.touchAction = "pan-x";
  nodeEl.style.userSelect = "text";
  rootEl.appendChild(nodeEl);

  const countListeners = (target: MockEventTarget): number =>
    Array.from(target.listeners.values()).reduce((sum, list) => sum + list.length, 0);

  const dispatchClick = (): boolean => {
    let prevented = false;
    nodeEl.dispatchMockEvent("click", {
      detail: 1,
      preventDefault: () => {
        prevented = true;
      },
      stopPropagation: () => {},
    });
    return prevented;
  };

  const ctrl = deponderRoot(rootEl as unknown as HTMLElement, { autoStart: false });
  ctrl.planet(nodeEl as unknown as HTMLElement, { id: "node" });
  const dragH = ctrl.drag(nodeEl as unknown as HTMLElement, { touchSlop: 8 });

  assert.equal(nodeEl.style.touchAction, "none");
  assert.equal(nodeEl.style.userSelect, "text");
  assert.equal(nodeEl.style.webkitUserSelect, "none");
  assert.equal(nodeEl.style.webkitTouchCallout, "none");
  assert.equal(nodeEl.listeners.get("touchmove")?.[0]?.passive, false);
  assert.equal(countListeners(mockWin), 0);
  assert.equal(nodeEl.listeners.get("contextmenu")?.length ?? 0, 0);
  assert.equal(nodeEl.listeners.get("dragstart")?.length ?? 0, 0);

  // Idle touchmove must NOT be prevented.
  let touchPrevented = false;
  nodeEl.dispatchMockEvent("touchmove", {
    cancelable: true,
    preventDefault: () => {
      touchPrevented = true;
    },
  });
  assert.equal(touchPrevented, false);

  // Touch down -> pending: touchmove MUST NOT preventDefault (keeps iOS tap-to-click alive).
  nodeEl.dispatchMockEvent("pointerdown", {
    pointerId: 20,
    button: 0,
    pointerType: "touch",
    isPrimary: true,
    clientX: 400,
    clientY: 300,
  });
  nodeEl.dispatchMockEvent("touchmove", {
    cancelable: true,
    preventDefault: () => {
      touchPrevented = true;
    },
  });
  assert.equal(touchPrevented, false);

  // Cross touchSlop on window capture listener: skips setPointerCapture for touch on window,
  // ignores spurious lostpointercapture, prevents touchmove/contextmenu/dragstart only while active.
  mockWin.dispatchMockEvent("pointermove", { pointerId: 20, clientX: 430, clientY: 310 }, true);
  assert.equal(nodeEl.captureCount, 0);
  assert.equal(ctrl.world.getPlanetState("node")!.isPressed, true);
  const xAfterSlop = ctrl.world.getPlanetState("node")!.x;

  nodeEl.dispatchMockEvent("touchmove", {
    cancelable: false,
    preventDefault: () => {
      touchPrevented = true;
    },
  });
  assert.equal(touchPrevented, false);

  nodeEl.dispatchMockEvent("touchmove", {
    cancelable: true,
    preventDefault: () => {
      touchPrevented = true;
    },
  });
  assert.equal(touchPrevented, true);

  let contextPrevented = false;
  nodeEl.dispatchMockEvent("contextmenu", {
    preventDefault: () => {
      contextPrevented = true;
    },
  });
  assert.equal(contextPrevented, true);

  let dragStartPrevented = false;
  nodeEl.dispatchMockEvent("dragstart", {
    preventDefault: () => {
      dragStartPrevented = true;
    },
  });
  assert.equal(dragStartPrevented, true);

  nodeEl.dispatchMockEvent("lostpointercapture", { pointerId: 20 });
  assert.equal(ctrl.world.getPlanetState("node")!.isPressed, true);

  mockWin.dispatchMockEvent("pointermove", { pointerId: 20, clientX: 490, clientY: 340 }, true);
  assert.ok(ctrl.world.getPlanetState("node")!.x > xAfterSlop + 40);
  mockWin.dispatchMockEvent("pointerup", { pointerId: 20, clientX: 490, clientY: 340 }, true);
  assert.equal(ctrl.world.getPlanetState("node")!.isPressed, false);
  assert.equal(countListeners(mockWin), 0);
  assert.equal(nodeEl.listeners.get("contextmenu")?.length ?? 0, 0);
  assert.equal(nodeEl.listeners.get("dragstart")?.length ?? 0, 0);

  // Post-pointerup touchmove returns to non-prevented.
  touchPrevented = false;
  nodeEl.dispatchMockEvent("touchmove", {
    cancelable: true,
    preventDefault: () => {
      touchPrevented = true;
    },
  });
  assert.equal(touchPrevented, false);

  // pointercancel exits cleanly and does NOT arm click suppression.
  nodeEl.dispatchMockEvent("pointerdown", {
    pointerId: 25,
    button: 0,
    pointerType: "touch",
    isPrimary: true,
    clientX: 490,
    clientY: 340,
  });
  mockWin.dispatchMockEvent("pointermove", { pointerId: 25, clientX: 520, clientY: 340 }, true);
  assert.equal(ctrl.world.getPlanetState("node")!.isPressed, true);
  mockWin.dispatchMockEvent("pointercancel", { pointerId: 25 }, true);
  assert.equal(ctrl.world.getPlanetState("node")!.isPressed, false);
  assert.equal(countListeners(mockWin), 0);
  assert.equal(nodeEl.listeners.get("dragstart")?.length ?? 0, 0);
  assert.equal(dispatchClick(), false);

  // Blur is non-capture on window (child blur during capture phase does NOT abort),
  // and neither blur nor visibility hidden arms click suppression.
  nodeEl.dispatchMockEvent("pointerdown", {
    pointerId: 21,
    button: 0,
    pointerType: "touch",
    isPrimary: true,
    clientX: 490,
    clientY: 340,
  });
  mockWin.dispatchMockEvent("pointermove", { pointerId: 21, clientX: 520, clientY: 360 }, true);
  mockWin.dispatchMockEvent("blur", {}, true);
  assert.equal(ctrl.world.getPlanetState("node")!.isPressed, true);
  mockWin.dispatchMockEvent("blur", {});
  assert.equal(ctrl.world.getPlanetState("node")!.isPressed, false);
  assert.equal(countListeners(mockWin), 0);
  assert.equal(dispatchClick(), false);

  nodeEl.dispatchMockEvent("pointerdown", {
    pointerId: 22,
    button: 0,
    pointerType: "touch",
    isPrimary: true,
    clientX: 520,
    clientY: 360,
  });
  mockWin.dispatchMockEvent("pointermove", { pointerId: 22, clientX: 540, clientY: 360 }, true);
  doc.visibilityState = "hidden";
  doc.dispatchMockEvent("visibilitychange", {});
  assert.equal(ctrl.world.getPlanetState("node")!.isPressed, false);
  assert.equal(dispatchClick(), false);
  doc.visibilityState = "visible";

  // Mouse still acquires/releases capture on window and recovers wedged same pointerId (even with
  // isPrimary: false), continuing smoothly into a new drag.
  nodeEl.dispatchMockEvent("pointerdown", {
    pointerId: 1,
    button: 0,
    pointerType: "mouse",
    isPrimary: true,
    clientX: 540,
    clientY: 360,
  });
  assert.equal(nodeEl.listeners.get("contextmenu")?.length ?? 0, 0);
  mockWin.dispatchMockEvent("pointermove", { pointerId: 1, clientX: 560, clientY: 360 }, true);
  assert.equal(nodeEl.captureCount, 1);
  const xBeforeMouseRecovery = ctrl.world.getPlanetState("node")!.x;
  nodeEl.dispatchMockEvent("pointerdown", {
    pointerId: 1,
    button: 0,
    pointerType: "mouse",
    isPrimary: false,
    clientX: 560,
    clientY: 360,
  });
  assert.equal(nodeEl.releaseCount, 1);
  assert.equal(ctrl.world.getPlanetState("node")!.isPressed, false);
  mockWin.dispatchMockEvent("pointermove", { pointerId: 1, clientX: 600, clientY: 360 }, true);
  assert.equal(nodeEl.captureCount, 2);
  assert.equal(ctrl.world.getPlanetState("node")!.isPressed, true);
  assert.ok(ctrl.world.getPlanetState("node")!.x > xBeforeMouseRecovery + 25);
  mockWin.dispatchMockEvent("pointerup", { pointerId: 1, clientX: 600, clientY: 360 }, true);
  assert.equal(nodeEl.releaseCount, 2);
  assert.equal(countListeners(mockWin), 0);

  // Stale touch recovery with new primary pointerId, then mid-drag planetId configure exits cleanly.
  nodeEl.dispatchMockEvent("pointerdown", {
    pointerId: 23,
    button: 0,
    pointerType: "touch",
    isPrimary: true,
    clientX: 560,
    clientY: 360,
  });
  mockWin.dispatchMockEvent("pointermove", { pointerId: 23, clientX: 580, clientY: 360 }, true);
  const xBeforeRecovery = ctrl.world.getPlanetState("node")!.x;
  nodeEl.dispatchMockEvent("pointerdown", {
    pointerId: 24,
    button: 0,
    pointerType: "touch",
    isPrimary: true,
    clientX: 580,
    clientY: 360,
  });
  mockWin.dispatchMockEvent("pointermove", { pointerId: 24, clientX: 620, clientY: 360 }, true);
  assert.ok(ctrl.world.getPlanetState("node")!.x > xBeforeRecovery + 25);

  dragH.update({ planetId: "other" });
  assert.equal(ctrl.world.getPlanetState("node")!.isPressed, false);
  assert.equal(countListeners(mockWin), 0);
  assert.equal(doc.listeners.get("visibilitychange")?.length ?? 0, 0);
  assert.equal(dispatchClick(), false);

  dragH.destroy();
  assert.equal(nodeEl.style.touchAction, "pan-x");
  assert.equal(nodeEl.style.userSelect, "text");
  assert.equal(nodeEl.style.webkitUserSelect, "");
  assert.equal(nodeEl.style.webkitTouchCallout, "");
  assert.equal(countListeners(nodeEl), 0);
  ctrl.destroy();
});

test("deponderDrag lifecycle edge cases: pending disable, mid-drag destroy, missing body abort, and touchSlop clamping", () => {
  const doc = new MockDocument();
  const mockWin = new MockEventTarget();
  doc.defaultView = mockWin;

  const rootEl = new MockElement(doc, { left: 0, top: 0, width: 800, height: 600 });
  const nodeEl = new MockElement(doc, { left: 350, top: 275, width: 100, height: 50 });
  nodeEl.style.touchAction = "pan-x";
  rootEl.appendChild(nodeEl);

  const countListeners = (target: MockEventTarget): number =>
    Array.from(target.listeners.values()).reduce((sum, list) => sum + list.length, 0);

  const ctrl = deponderRoot(rootEl as unknown as HTMLElement, { autoStart: false });
  const pHandle = ctrl.planet(nodeEl as unknown as HTMLElement, { id: "node" });

  // Mounting disabled does not touch inline styles; enabling applies them.
  const dragH = ctrl.drag(nodeEl as unknown as HTMLElement, { enabled: false, touchSlop: 8 });
  assert.equal(nodeEl.style.touchAction, "pan-x");
  dragH.update({ enabled: true, touchSlop: 8 });
  assert.equal(nodeEl.style.touchAction, "none");

  // update({ enabled: false }) during pending detaches active listeners and restores styles.
  nodeEl.dispatchMockEvent("pointerdown", {
    pointerId: 1,
    button: 0,
    pointerType: "touch",
    isPrimary: true,
    clientX: 400,
    clientY: 300,
  });
  assert.ok(countListeners(mockWin) > 0);
  dragH.update({ enabled: false });
  assert.equal(countListeners(mockWin), 0);
  assert.equal(nodeEl.listeners.get("dragstart")?.length ?? 0, 0);
  assert.equal(nodeEl.listeners.get("contextmenu")?.length ?? 0, 0);
  assert.equal(nodeEl.style.touchAction, "pan-x");
  const xAfterPendingDisable = ctrl.world.getPlanetState("node")!.x;
  mockWin.dispatchMockEvent("pointermove", { pointerId: 1, clientX: 450, clientY: 300 }, true);
  assert.equal(ctrl.world.getPlanetState("node")!.isPressed, false);
  assert.equal(ctrl.world.getPlanetState("node")!.x, xAfterPendingDisable);

  // Negative & NaN touchSlop clamp/fall back to default 8px; touchSlop: 0 drags immediately without offset jump.
  for (const invalidSlop of [-5, Number.NaN]) {
    dragH.update({ enabled: true, touchSlop: invalidSlop });
    const startX = ctrl.world.getPlanetState("node")!.x;
    nodeEl.dispatchMockEvent("pointerdown", { pointerId: 2, button: 0, pointerType: "mouse", isPrimary: true, clientX: 400, clientY: 300 });
    mockWin.dispatchMockEvent("pointermove", { pointerId: 2, clientX: 405, clientY: 300 }, true);
    assert.equal(ctrl.world.getPlanetState("node")!.isPressed, false);
    assert.equal(ctrl.world.getPlanetState("node")!.x, startX);
    mockWin.dispatchMockEvent("pointermove", { pointerId: 2, clientX: 412, clientY: 300 }, true);
    assert.equal(ctrl.world.getPlanetState("node")!.isPressed, true);
    assert.ok(ctrl.world.getPlanetState("node")!.x > startX);
    mockWin.dispatchMockEvent("pointerup", { pointerId: 2, clientX: 412, clientY: 300 }, true);
  }

  dragH.update({ enabled: true, touchSlop: 0 });
  const zeroSlopStartX = ctrl.world.getPlanetState("node")!.x;
  nodeEl.dispatchMockEvent("pointerdown", { pointerId: 3, button: 0, pointerType: "mouse", isPrimary: true, clientX: 400, clientY: 300 });
  mockWin.dispatchMockEvent("pointermove", { pointerId: 3, clientX: 401, clientY: 300 }, true);
  assert.equal(ctrl.world.getPlanetState("node")!.isPressed, true);
  assert.ok(Math.abs(ctrl.world.getPlanetState("node")!.x - (zeroSlopStartX + 1)) < 1e-2);
  mockWin.dispatchMockEvent("pointerup", { pointerId: 3, clientX: 401, clientY: 300 }, true);

  // destroy() mid-drag un-presses body, releases capture, clears all listeners, and restores styles.
  const releasesBeforeDestroy = nodeEl.releaseCount;
  nodeEl.dispatchMockEvent("pointerdown", { pointerId: 4, button: 0, pointerType: "mouse", isPrimary: true, clientX: 400, clientY: 300 });
  mockWin.dispatchMockEvent("pointermove", { pointerId: 4, clientX: 430, clientY: 300 }, true);
  assert.equal(ctrl.world.getPlanetState("node")!.isPressed, true);
  dragH.destroy();
  assert.equal(ctrl.world.getPlanetState("node")!.isPressed, false);
  assert.equal(nodeEl.releaseCount, releasesBeforeDestroy + 1);
  assert.equal(nodeEl.activeCaptures.size, 0);
  assert.equal(countListeners(mockWin), 0);
  assert.equal(countListeners(nodeEl), 0);
  assert.equal(nodeEl.style.touchAction, "pan-x");

  // body === null during pending aborts cleanly without capturing or leaking listeners.
  const dragH2 = ctrl.drag(nodeEl as unknown as HTMLElement, { touchSlop: 8 });
  const capturesBeforeMissingBody = nodeEl.captureCount;
  nodeEl.dispatchMockEvent("pointerdown", { pointerId: 5, button: 0, pointerType: "mouse", isPrimary: true, clientX: 400, clientY: 300 });
  pHandle.destroy();
  mockWin.dispatchMockEvent("pointermove", { pointerId: 5, clientX: 440, clientY: 300 }, true);
  assert.equal(nodeEl.captureCount, capturesBeforeMissingBody);
  assert.equal(countListeners(mockWin), 0);
  assert.equal(nodeEl.listeners.get("dragstart")?.length ?? 0, 0);

  dragH2.destroy();
  ctrl.destroy();
});

test("deponderDrag re-entrancy guards: destroy/disable during bringToFront, setPointerCapture, setPressed, configure, and stale recovery", () => {
  const countListeners = (target: MockEventTarget): number =>
    Array.from(target.listeners.values()).reduce((sum, list) => sum + list.length, 0);

  function createFixture(hooks: { onWake?: (awake: boolean) => void; onPose?: () => void }) {
    const doc = new MockDocument();
    const mockWin = new MockEventTarget();
    doc.defaultView = mockWin;
    const rootEl = new MockElement(doc, { left: 0, top: 0, width: 800, height: 600 });
    const aEl = new MockElement(doc, { left: 260, top: 275, width: 100, height: 50 });
    const bEl = new MockElement(doc, { left: 460, top: 275, width: 100, height: 50 });
    const rubberEl = new MockElement(doc, { left: 360, top: 290, width: 100, height: 20 });
    rootEl.appendChild(rubberEl);
    rootEl.appendChild(aEl);
    rootEl.appendChild(bEl);

    const ctrl = deponderRoot(rootEl as unknown as HTMLElement, {
      autoStart: false,
      onWakeChange: (awake) => hooks.onWake?.(awake),
    });
    ctrl.planet(aEl as unknown as HTMLElement, { id: "a" });
    ctrl.planet(bEl as unknown as HTMLElement, { id: "b", physics: { pinned: true } });
    ctrl.rubber(rubberEl as unknown as HTMLElement, {
      startId: "a",
      endId: "b",
      onPoseUpdate: () => hooks.onPose?.(),
    });
    const dragH = ctrl.drag(aEl as unknown as HTMLElement, { touchSlop: 8 });
    return { doc, mockWin, aEl, ctrl, dragH };
  }

  // 1. Re-entrant destroy() and update({ enabled: false }) inside bringToFront -> onPoseUpdate.
  for (const mode of ["destroy", "disable"] as const) {
    let armed = false;
    let triggered = false;
    const fx = createFixture({
      onPose: () => {
        if (!armed) return;
        armed = false;
        triggered = true;
        if (mode === "destroy") fx.dragH.destroy();
        else fx.dragH.update({ enabled: false });
      },
    });
    const startX = fx.ctrl.world.getPlanetState("a")!.x;
    fx.aEl.dispatchMockEvent("pointerdown", { pointerId: 1, button: 0, pointerType: "mouse", isPrimary: true, clientX: 310, clientY: 300 });
    armed = true;
    fx.mockWin.dispatchMockEvent("pointermove", { pointerId: 1, clientX: 360, clientY: 300 }, true);

    assert.equal(triggered, true);
    assert.equal(fx.aEl.captureCount, 0);
    assert.equal(fx.ctrl.world.getPlanetState("a")!.isPressed, false);
    assert.equal(fx.ctrl.world.getPlanetState("a")!.x, startX);
    assert.equal(countListeners(fx.mockWin), 0);
    assert.equal(fx.aEl.style.touchAction, "");
    if (mode === "destroy") assert.equal(countListeners(fx.aEl), 0);
    fx.ctrl.destroy();
  }

  // 2. Re-entrant destroy() inside setPointerCapture releases capture and skips setPressed(true)/moveTo.
  {
    const fx = createFixture({});
    const origSetCapture = fx.aEl.setPointerCapture.bind(fx.aEl);
    let triggered = false;
    fx.aEl.setPointerCapture = (pointerId: number) => {
      origSetCapture(pointerId);
      triggered = true;
      fx.dragH.destroy();
    };
    const startX = fx.ctrl.world.getPlanetState("a")!.x;
    fx.aEl.dispatchMockEvent("pointerdown", { pointerId: 2, button: 0, pointerType: "mouse", isPrimary: true, clientX: 310, clientY: 300 });
    fx.mockWin.dispatchMockEvent("pointermove", { pointerId: 2, clientX: 360, clientY: 300 }, true);

    assert.equal(triggered, true);
    assert.equal(fx.aEl.captureCount, 1);
    assert.equal(fx.aEl.releaseCount, 1);
    assert.equal(fx.aEl.activeCaptures.size, 0);
    assert.equal(fx.ctrl.world.getPlanetState("a")!.isPressed, false);
    assert.equal(fx.ctrl.world.getPlanetState("a")!.x, startX);
    assert.equal(countListeners(fx.mockWin), 0);
    assert.equal(countListeners(fx.aEl), 0);
    fx.ctrl.destroy();
  }

  // 3. Re-entrant destroy() and update({ enabled: false }) inside setPressed(true) -> onWakeChange(true).
  for (const mode of ["destroy", "disable"] as const) {
    let armed = false;
    let triggered = false;
    const fx = createFixture({
      onWake: (awake) => {
        if (!armed || !awake) return;
        armed = false;
        triggered = true;
        if (mode === "destroy") fx.dragH.destroy();
        else fx.dragH.update({ enabled: false });
      },
    });
    for (let i = 0; i < 600; i += 1) {
      if (!fx.ctrl.stepFrame(0.016)) break;
    }
    assert.equal(fx.ctrl.isAwake, false);

    const startX = fx.ctrl.world.getPlanetState("a")!.x;
    fx.aEl.dispatchMockEvent("pointerdown", { pointerId: 3, button: 0, pointerType: "mouse", isPrimary: true, clientX: 310, clientY: 300 });
    armed = true;
    fx.mockWin.dispatchMockEvent("pointermove", { pointerId: 3, clientX: 360, clientY: 300 }, true);

    assert.equal(triggered, true);
    assert.equal(fx.ctrl.world.getPlanetState("a")!.isPressed, false);
    assert.equal(fx.aEl.activeCaptures.size, 0);
    assert.equal(fx.aEl.releaseCount, fx.aEl.captureCount);
    assert.equal(fx.ctrl.world.getPlanetState("a")!.x, startX);
    assert.equal(countListeners(fx.mockWin), 0);
    assert.equal(fx.aEl.style.touchAction, "");
    if (mode === "destroy") assert.equal(countListeners(fx.aEl), 0);
    fx.ctrl.destroy();
  }

  // 4. Re-entrant destroy() and newer update() inside configure -> exitToIdle -> onPoseUpdate.
  {
    let armed = false;
    let triggered = false;
    const fx = createFixture({
      onPose: () => {
        if (!armed) return;
        armed = false;
        triggered = true;
        fx.dragH.destroy();
      },
    });
    fx.aEl.dispatchMockEvent("pointerdown", { pointerId: 4, button: 0, pointerType: "mouse", isPrimary: true, clientX: 310, clientY: 300 });
    fx.mockWin.dispatchMockEvent("pointermove", { pointerId: 4, clientX: 340, clientY: 300 }, true);
    armed = true;
    fx.dragH.update({ planetId: "b" });

    assert.equal(triggered, true);
    assert.equal(fx.aEl.style.touchAction, "");
    assert.equal(countListeners(fx.aEl), 0);
    assert.equal(countListeners(fx.mockWin), 0);
    assert.equal(fx.ctrl.world.getPlanetState("a")!.isPressed, false);
    fx.ctrl.destroy();
  }
  {
    let armed = false;
    let triggered = false;
    const fx = createFixture({
      onPose: () => {
        if (!armed) return;
        armed = false;
        triggered = true;
        fx.dragH.update({ enabled: true, touchSlop: 0 });
      },
    });
    fx.aEl.dispatchMockEvent("pointerdown", { pointerId: 5, button: 0, pointerType: "mouse", isPrimary: true, clientX: 310, clientY: 300 });
    fx.mockWin.dispatchMockEvent("pointermove", { pointerId: 5, clientX: 340, clientY: 300 }, true);
    armed = true;
    fx.dragH.update({ enabled: false });

    assert.equal(triggered, true);
    assert.equal(fx.aEl.style.touchAction, "none");
    // Newer config (enabled: true, touchSlop: 0) must NOT be clobbered by outer configure.
    const xBefore = fx.ctrl.world.getPlanetState("a")!.x;
    fx.aEl.dispatchMockEvent("pointerdown", { pointerId: 6, button: 0, pointerType: "mouse", isPrimary: true, clientX: 340, clientY: 300 });
    fx.mockWin.dispatchMockEvent("pointermove", { pointerId: 6, clientX: 342, clientY: 300 }, true);
    assert.equal(fx.ctrl.world.getPlanetState("a")!.isPressed, true);
    assert.ok(fx.ctrl.world.getPlanetState("a")!.x > xBefore);
    fx.ctrl.destroy();
  }

  // 5. Re-entrant destroy() and update({ enabled: false }) during stale-pointer recovery in case "down".
  for (const mode of ["destroy", "disable"] as const) {
    let armed = false;
    let triggered = false;
    const fx = createFixture({
      onPose: () => {
        if (!armed) return;
        armed = false;
        triggered = true;
        if (mode === "destroy") fx.dragH.destroy();
        else fx.dragH.update({ enabled: false });
      },
    });
    fx.aEl.dispatchMockEvent("pointerdown", { pointerId: 7, button: 0, pointerType: "mouse", isPrimary: true, clientX: 310, clientY: 300 });
    fx.mockWin.dispatchMockEvent("pointermove", { pointerId: 7, clientX: 340, clientY: 300 }, true);
    assert.equal(fx.ctrl.world.getPlanetState("a")!.isPressed, true);

    armed = true;
    fx.aEl.dispatchMockEvent("pointerdown", { pointerId: 7, button: 0, pointerType: "mouse", isPrimary: true, clientX: 340, clientY: 300 });

    assert.equal(triggered, true);
    assert.equal(fx.ctrl.world.getPlanetState("a")!.isPressed, false);
    assert.equal(countListeners(fx.mockWin), 0);
    assert.equal(fx.doc.listeners.get("visibilitychange")?.length ?? 0, 0);
    assert.equal(fx.aEl.listeners.get("dragstart")?.length ?? 0, 0);
    assert.equal(fx.aEl.style.touchAction, "");
    if (mode === "destroy") {
      assert.equal(countListeners(fx.aEl), 0);
    } else {
      const xLocked = fx.ctrl.world.getPlanetState("a")!.x;
      fx.mockWin.dispatchMockEvent("pointermove", { pointerId: 7, clientX: 400, clientY: 300 }, true);
      assert.equal(fx.ctrl.world.getPlanetState("a")!.isPressed, false);
      assert.equal(fx.ctrl.world.getPlanetState("a")!.x, xLocked);
    }
    fx.ctrl.destroy();
  }
});
