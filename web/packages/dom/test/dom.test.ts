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

type ListenerEntry = { fn: (e: unknown) => void; capture: boolean };

class MockElement {
  readonly style = new MockStyle();
  readonly listeners = new Map<string, ListenerEntry[]>();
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

  addEventListener(type: string, fn: (e: unknown) => void, capture = false): void {
    const list = this.listeners.get(type) ?? [];
    list.push({ fn, capture });
    this.listeners.set(type, list);
  }

  removeEventListener(type: string, fn: (e: unknown) => void, capture = false): void {
    const list = this.listeners.get(type);
    if (!list) return;
    this.listeners.set(
      type,
      list.filter((entry) => entry.fn !== fn || entry.capture !== capture),
    );
  }

  dispatchMockEvent(type: string, event: Record<string, unknown>, captureOnly = false): void {
    const list = this.listeners.get(type) ?? [];
    for (const entry of list) {
      if (captureOnly && !entry.capture) continue;
      entry.fn(event);
    }
  }
}

class MockDocument {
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

test("deponderDrag defers pointer capture until touchSlop, preserves taps, and auto-resets click suppression", async () => {
  const doc = new MockDocument();
  const rootEl = new MockElement(doc, { left: 0, top: 0, width: 800, height: 600 });
  const nodeEl = new MockElement(doc, { left: 350, top: 275, width: 100, height: 50 });
  rootEl.appendChild(nodeEl);

  const ctrl = deponderRoot(rootEl as unknown as HTMLElement, { autoStart: false });
  ctrl.planet(nodeEl as unknown as HTMLElement, { id: "node" });
  ctrl.drag(nodeEl as unknown as HTMLElement, { touchSlop: 8 });
  assert.equal(nodeEl.style.touchAction, "none");

  const startX = ctrl.world.getPlanetState("node")!.x;

  // Tap (< touchSlop): must NOT capture pointer, move planet, or suppress click.
  nodeEl.dispatchMockEvent("pointerdown", { pointerId: 1, button: 0, pointerType: "mouse", clientX: 400, clientY: 300 });
  nodeEl.dispatchMockEvent("pointermove", { pointerId: 1, clientX: 403, clientY: 302 });
  assert.equal(nodeEl.captureCount, 0);
  nodeEl.dispatchMockEvent("pointerup", { pointerId: 1, clientX: 403, clientY: 302 });
  assert.equal(nodeEl.releaseCount, 0);

  let prevented = false;
  nodeEl.dispatchMockEvent(
    "click",
    {
      preventDefault: () => {
        prevented = true;
      },
      stopPropagation: () => {},
    },
    true,
  );
  assert.equal(prevented, false);
  assert.equal(ctrl.world.getPlanetState("node")!.x, startX);

  // Real drag (>= touchSlop): captures pointer once threshold crossed, moves planet, and suppresses trailing click.
  nodeEl.dispatchMockEvent("pointerdown", { pointerId: 2, button: 0, pointerType: "mouse", clientX: 400, clientY: 300 });
  assert.equal(nodeEl.captureCount, 0);
  nodeEl.dispatchMockEvent("pointermove", { pointerId: 2, clientX: 460, clientY: 340 });
  assert.equal(nodeEl.captureCount, 1);
  nodeEl.dispatchMockEvent("pointerup", { pointerId: 2, clientX: 460, clientY: 340 });
  assert.equal(nodeEl.releaseCount, 1);

  nodeEl.dispatchMockEvent(
    "click",
    {
      preventDefault: () => {
        prevented = true;
      },
      stopPropagation: () => {},
    },
    true,
  );
  assert.equal(prevented, true);
  assert.ok(ctrl.world.getPlanetState("node")!.x > startX + 30);
  assert.ok(ctrl.zOrder("node") > 0);

  // Drag followed by pointerup WITHOUT a click event (e.g. released outside element):
  // timer must auto-clear suppression so a later click (keyboard Enter) is not swallowed.
  nodeEl.dispatchMockEvent("pointerdown", { pointerId: 3, button: 0, pointerType: "mouse", clientX: 460, clientY: 340 });
  nodeEl.dispatchMockEvent("pointermove", { pointerId: 3, clientX: 500, clientY: 360 });
  nodeEl.dispatchMockEvent("pointerup", { pointerId: 3, clientX: 500, clientY: 360 });
  await new Promise((resolve) => setTimeout(resolve, 10));
  prevented = false;
  nodeEl.dispatchMockEvent(
    "click",
    {
      preventDefault: () => {
        prevented = true;
      },
      stopPropagation: () => {},
    },
    true,
  );
  assert.equal(prevented, false);

  ctrl.destroy();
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
