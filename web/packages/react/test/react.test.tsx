import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import {
  DeponderDefaultRubber,
  DeponderRoot,
  DeponderRubberInsets,
  deponderRoot,
  useDeponderDrag,
  useDeponderPlanet,
  useDeponderRoot,
  useDeponderRubber,
  useDeponderStretch,
  useMergedRefs,
} from "@cinpecan/deponder-react";

type EffectEntry = {
  create: () => void | (() => void);
  cleanup?: void | (() => void);
  deps?: unknown[];
};

function depsEqual(a?: unknown[], b?: unknown[]): boolean {
  if (!a || !b) return false;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (!Object.is(a[i], b[i])) return false;
  }
  return true;
}

function createHookHarness(contextValue: unknown) {
  const states: Array<{ current: unknown }> = [];
  const effects: EffectEntry[] = [];
  let cursor = 0;
  let effectCursor = 0;

  const internals = (
    React as unknown as {
      __CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE: { H: unknown };
    }
  ).__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;

  function render<TProps>(Component: (props: TProps) => unknown, props: TProps): unknown {
    const prevH = internals.H;
    cursor = 0;
    effectCursor = 0;
    internals.H = {
      readContext() {
        return contextValue;
      },
      useContext() {
        return contextValue;
      },
      useState(initial: unknown) {
        const idx = cursor++;
        if (idx >= states.length) {
          const init = typeof initial === "function" ? (initial as () => unknown)() : initial;
          states.push({ current: init });
        }
        const entry = states[idx];
        return [
          entry.current,
          (next: unknown) => {
            entry.current = typeof next === "function" ? (next as (p: unknown) => unknown)(entry.current) : next;
          },
        ];
      },
      useRef(initial: unknown) {
        const idx = cursor++;
        if (idx >= states.length) {
          states.push({ current: { current: initial } });
        }
        return states[idx].current;
      },
      useCallback(fn: unknown) {
        const idx = cursor++;
        if (idx >= states.length) {
          states.push({ current: fn });
        }
        return fn;
      },
      useEffect(create: () => void | (() => void), deps?: unknown[]) {
        const idx = effectCursor++;
        const prev = effects[idx];
        if (!prev || !depsEqual(prev.deps, deps)) {
          if (prev?.cleanup) prev.cleanup();
          const cleanup = create();
          effects[idx] = { create, cleanup, deps };
        }
      },
    };
    try {
      return Component(props);
    } finally {
      internals.H = prevH;
    }
  }

  function unmount(): void {
    for (const eff of effects) {
      eff.cleanup?.();
    }
    effects.length = 0;
  }

  return { render, unmount };
}

test("@cinpecan/deponder-react exports public bindings cleanly", () => {
  assert.equal(typeof DeponderRoot, "function");
  assert.equal(typeof DeponderDefaultRubber, "function");
  assert.equal(typeof useDeponderRoot, "function");
  assert.equal(typeof useDeponderPlanet, "function");
  assert.equal(typeof useDeponderRubber, "function");
  assert.equal(typeof useDeponderStretch, "function");
  assert.equal(typeof useDeponderDrag, "function");
  assert.equal(typeof useMergedRefs, "function");
  assert.equal(typeof deponderRoot, "function");
});

test("DeponderDefaultRubber reuses DOM handle across prop updates and useDeponderRubber propagates primitive option updates", () => {
  let defaultRubberCreateCount = 0;
  let defaultRubberDestroyCount = 0;
  const defaultRubberUpdates: unknown[] = [];

  let rubberCreateCount = 0;
  const rubberUpdates: unknown[] = [];

  const mockController = {
    defaultRubber(opts: unknown) {
      defaultRubberCreateCount += 1;
      defaultRubberUpdates.push(opts);
      const handle = (() => {}) as unknown as {
        element: object;
        update: (next: unknown) => void;
        destroy: () => void;
      };
      handle.element = {};
      handle.update = (next: unknown) => {
        defaultRubberUpdates.push(next);
      };
      handle.destroy = () => {
        defaultRubberDestroyCount += 1;
      };
      return handle;
    },
    rubber(_el: unknown, opts: unknown) {
      rubberCreateCount += 1;
      rubberUpdates.push(opts);
      return {
        update(next: unknown) {
          rubberUpdates.push(next);
        },
        destroy() {},
      };
    },
  };

  // 1. DeponderDefaultRubber must update in place without destroy/recreate when props change.
  const drHarness = createHookHarness(mockController);
  drHarness.render(DeponderDefaultRubber, {
    startId: "a",
    endId: "b",
    label: "first",
    arrowMode: "end",
  });
  assert.equal(defaultRubberCreateCount, 1);
  assert.equal(defaultRubberDestroyCount, 0);

  drHarness.render(DeponderDefaultRubber, {
    startId: "a",
    endId: "b",
    label: "second",
    arrowMode: "both",
    physics: { elasticity: 2.5 },
  });
  assert.equal(defaultRubberCreateCount, 1);
  assert.equal(defaultRubberDestroyCount, 0);
  assert.equal((defaultRubberUpdates.at(-1) as { label?: string }).label, "second");
  drHarness.unmount();
  assert.equal(defaultRubberDestroyCount, 1);

  // 2. useDeponderRubber must react to inline physics & insets primitive changes.
  const fakeEl = {} as HTMLElement;
  const rubberHarness = createHookHarness(mockController);
  const TestRubberHook = (p: { elasticity: number; insetDp: number }) => {
    const ref = useDeponderRubber("a", "b", {
      physics: { elasticity: p.elasticity },
      insets: DeponderRubberInsets.fixed(p.insetDp),
    });
    ref(fakeEl);
    return null;
  };
  rubberHarness.render(TestRubberHook, { elasticity: 1.0, insetDp: 8 });
  assert.equal(rubberCreateCount, 1);
  rubberHarness.render(TestRubberHook, { elasticity: 3.4, insetDp: 16 });
  assert.equal(rubberCreateCount, 1);
  const lastUpdate = rubberUpdates.at(-1) as { physics?: { elasticity?: number }; insets?: DeponderRubberInsets };
  assert.equal(lastUpdate.physics?.elasticity, 3.4);
  assert.equal(lastUpdate.insets?.start.valueDp, 16);
  rubberHarness.unmount();

  // 3. useMergedRefs attaches both object ref and callback ref.
  const mergedHarness = createHookHarness(mockController);
  const objRef = { current: null as string | null };
  let cbValue: string | null = null;
  const MergeProbe = () => {
    const merged = useMergedRefs<string>(objRef, (v) => {
      cbValue = v;
    });
    merged("node-1");
    return null;
  };
  mergedHarness.render(MergeProbe, {});
  assert.equal(objRef.current, "node-1");
  assert.equal(cbValue, "node-1");
  mergedHarness.unmount();
});
