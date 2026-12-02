import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  deponderRoot,
  type DeponderArrowMode,
  type DeponderDefaultRubberHandle,
  type DeponderDragOptions,
  type DeponderHandle,
  type DeponderPlanetOptions,
  type DeponderPreset,
  type DeponderPresetName,
  type DeponderRootController,
  type DeponderRubberInsetsSpec,
  type DeponderRubberOptions,
  type DeponderRubberStyleOptions,
  type DeponderStretchOptions,
  type PlanetPhysicsOptions,
  type RootPhysicsOptions,
  type RubberPhysicsOptions,
} from "@cinpecan/deponder-dom";

const DeponderRootContext = createContext<DeponderRootController | null>(null);

export function useDeponderRoot(): DeponderRootController | null {
  return useContext(DeponderRootContext);
}

export type DeponderRef<T> =
  | ((node: T | null) => void)
  | { current: T | null }
  | null
  | undefined;

function assignRef<T>(ref: DeponderRef<T>, value: T | null): void {
  if (!ref) return;
  if (typeof ref === "function") {
    ref(value);
  } else {
    ref.current = value;
  }
}

export interface DeponderRootProps {
  children?: ReactNode;
  physics?: RootPhysicsOptions | DeponderPreset | DeponderPresetName;
  scale?: number;
  className?: string;
  style?: CSSProperties;
  controllerRef?: DeponderRef<DeponderRootController>;
  onWakeChange?: (isAwake: boolean) => void;
}

export function DeponderRoot({
  children,
  physics,
  scale,
  className,
  style,
  controllerRef,
  onWakeChange,
}: DeponderRootProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [controller, setController] = useState<DeponderRootController | null>(null);
  const onWakeChangeRef = useRef(onWakeChange);
  onWakeChangeRef.current = onWakeChange;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ctrl = deponderRoot(el, {
      physics,
      scale,
      onWakeChange: (awake) => onWakeChangeRef.current?.(awake),
    });
    setController(ctrl);
    return () => {
      ctrl.destroy();
      setController(null);
    };
  }, []);

  useEffect(() => {
    assignRef(controllerRef, controller);
    return () => {
      assignRef(controllerRef, null);
    };
  }, [controller, controllerRef]);

  useEffect(() => {
    if (controller && physics !== undefined) {
      controller.updatePhysics(physics);
    }
  }, [controller, physics]);

  useEffect(() => {
    if (controller && scale !== undefined) {
      controller.setScale(scale);
    }
  }, [controller, scale]);

  return (
    <DeponderRootContext.Provider value={controller}>
      <div
        ref={containerRef}
        className={className}
        style={{ position: "relative", ...style }}
      >
        {children}
      </div>
    </DeponderRootContext.Provider>
  );
}

export function useDeponderPlanet<T extends HTMLElement = HTMLElement>(
  id: string,
  physics?: PlanetPhysicsOptions,
) {
  const controller = useDeponderRoot();
  const handleRef = useRef<DeponderHandle<DeponderPlanetOptions> | null>(null);
  const elRef = useRef<T | null>(null);
  const latestRef = useRef<DeponderPlanetOptions>({ id, physics });
  latestRef.current = { id, physics };

  const refCallback = useCallback(
    (node: T | null) => {
      if (elRef.current === node) return;
      handleRef.current?.destroy();
      handleRef.current = null;
      elRef.current = node;
      if (node && controller) {
        handleRef.current = controller.planet(node, latestRef.current);
      }
    },
    [controller],
  );

  useEffect(() => {
    if (!controller || !elRef.current) return;
    if (handleRef.current) {
      handleRef.current.update({ id, physics });
    } else {
      handleRef.current = controller.planet(elRef.current, { id, physics });
    }
  }, [controller, id, physics?.mass, physics?.repulsionRadiusDp, physics?.elasticity, physics?.pinned]);

  useEffect(() => {
    return () => {
      handleRef.current?.destroy();
      handleRef.current = null;
    };
  }, []);

  return refCallback;
}

export function useDeponderDrag<T extends HTMLElement = HTMLElement>(
  options: DeponderDragOptions = {},
) {
  const controller = useDeponderRoot();
  const handleRef = useRef<DeponderHandle<DeponderDragOptions> | null>(null);
  const elRef = useRef<T | null>(null);
  const latestRef = useRef(options);
  latestRef.current = options;

  const refCallback = useCallback(
    (node: T | null) => {
      if (elRef.current === node) return;
      handleRef.current?.destroy();
      handleRef.current = null;
      elRef.current = node;
      if (node && controller) {
        handleRef.current = controller.drag(node, latestRef.current);
      }
    },
    [controller],
  );

  useEffect(() => {
    if (!controller || !elRef.current) return;
    if (handleRef.current) {
      handleRef.current.update(options);
    } else {
      handleRef.current = controller.drag(elRef.current, options);
    }
  }, [controller, options.enabled, options.planetId, options.bringToFrontOnPress, options.touchSlop]);

  useEffect(() => {
    return () => {
      handleRef.current?.destroy();
      handleRef.current = null;
    };
  }, []);

  return refCallback;
}

export function useDeponderRubber<T extends HTMLElement = HTMLElement>(
  startId: string,
  endId: string,
  options: Omit<DeponderRubberOptions, "startId" | "endId"> = {},
) {
  const controller = useDeponderRoot();
  const handleRef = useRef<DeponderHandle<DeponderRubberOptions> | null>(null);
  const elRef = useRef<T | null>(null);
  const onPoseUpdateRef = useRef(options.onPoseUpdate);
  onPoseUpdateRef.current = options.onPoseUpdate;
  const hasOnPoseUpdate = options.onPoseUpdate !== undefined;
  const stableOnPoseUpdate = useCallback(
    (slot: Parameters<NonNullable<DeponderRubberOptions["onPoseUpdate"]>>[0]) => {
      onPoseUpdateRef.current?.(slot);
    },
    [],
  );

  const buildResolvedOptions = (): DeponderRubberOptions => ({
    startId,
    endId,
    physics: options.physics,
    insets: options.insets,
    explicitNonStretchedWidth: options.explicitNonStretchedWidth,
    explicitAdaptiveContentWidth: options.explicitAdaptiveContentWidth,
    onPoseUpdate: hasOnPoseUpdate ? stableOnPoseUpdate : undefined,
  });

  const latestRef = useRef<DeponderRubberOptions>(buildResolvedOptions());
  latestRef.current = buildResolvedOptions();

  const refCallback = useCallback(
    (node: T | null) => {
      if (elRef.current === node) return;
      handleRef.current?.destroy();
      handleRef.current = null;
      elRef.current = node;
      if (node && controller) {
        handleRef.current = controller.rubber(node, latestRef.current);
      }
    },
    [controller],
  );

  useEffect(() => {
    if (!controller || !elRef.current) return;
    const next = buildResolvedOptions();
    if (handleRef.current) {
      handleRef.current.update(next);
    } else {
      handleRef.current = controller.rubber(elRef.current, next);
    }
  }, [
    controller,
    startId,
    endId,
    options.physics?.elasticity,
    options.physics?.naturalLengthDp,
    options.physics?.contentPaddingDp,
    options.physics?.minLengthDp,
    options.physics?.maxLengthDp,
    options.insets?.start.mode,
    options.insets?.start.valueDp,
    options.insets?.end.mode,
    options.insets?.end.valueDp,
    options.explicitNonStretchedWidth,
    options.explicitAdaptiveContentWidth,
    hasOnPoseUpdate,
  ]);

  useEffect(() => {
    return () => {
      handleRef.current?.destroy();
      handleRef.current = null;
    };
  }, []);

  return refCallback;
}

export function useDeponderStretch<T extends HTMLElement = HTMLElement>(
  options: DeponderStretchOptions = {},
) {
  const controller = useDeponderRoot();
  const handleRef = useRef<DeponderHandle<DeponderStretchOptions> | null>(null);
  const elRef = useRef<T | null>(null);
  const latestRef = useRef(options);
  latestRef.current = options;

  const refCallback = useCallback(
    (node: T | null) => {
      if (elRef.current === node) return;
      handleRef.current?.destroy();
      handleRef.current = null;
      elRef.current = node;
      if (node && controller) {
        handleRef.current = controller.stretch(node, latestRef.current);
      }
    },
    [controller],
  );

  useEffect(() => {
    if (!controller || !elRef.current) return;
    if (handleRef.current) {
      handleRef.current.update(options);
    } else {
      handleRef.current = controller.stretch(elRef.current, options);
    }
  }, [controller, options.enabled]);

  useEffect(() => {
    return () => {
      handleRef.current?.destroy();
      handleRef.current = null;
    };
  }, []);

  return refCallback;
}

export interface DeponderDefaultRubberProps {
  startId: string;
  endId: string;
  label?: string;
  arrowMode?: DeponderArrowMode;
  physics?: RubberPhysicsOptions;
  insets?: DeponderRubberInsetsSpec;
  style?: DeponderRubberStyleOptions;
}

export function DeponderDefaultRubber(props: DeponderDefaultRubberProps) {
  const controller = useDeponderRoot();
  const handleRef = useRef<DeponderDefaultRubberHandle | null>(null);
  const latestPropsRef = useRef(props);
  latestPropsRef.current = props;

  useEffect(() => {
    if (!controller) return;
    const handle = controller.defaultRubber(latestPropsRef.current);
    handleRef.current = handle;
    return () => {
      handle.destroy();
      if (handleRef.current === handle) {
        handleRef.current = null;
      }
    };
  }, [controller]);

  useEffect(() => {
    if (!controller || !handleRef.current) return;
    handleRef.current.update(props);
  }, [
    controller,
    props.startId,
    props.endId,
    props.label,
    props.arrowMode,
    props.physics?.elasticity,
    props.physics?.naturalLengthDp,
    props.physics?.contentPaddingDp,
    props.physics?.minLengthDp,
    props.physics?.maxLengthDp,
    props.insets?.start.mode,
    props.insets?.start.valueDp,
    props.insets?.end.mode,
    props.insets?.end.valueDp,
    props.style?.lineColor,
    props.style?.lineThickness,
    props.style?.arrowSize,
    props.style?.labelColor,
    props.style?.labelTextSize,
    props.style?.labelBackgroundColor,
  ]);

  return null;
}

/**
 * Combines multiple React refs into a memoized callback ref so element attachment remains stable
 * across parent re-renders (preventing unnecessary planet/drag teardown and re-registration).
 */
export function useMergedRefs<T>(...refs: Array<DeponderRef<T>>): (node: T | null) => void {
  return useCallback(
    (node: T | null) => {
      for (const ref of refs) {
        assignRef(ref, node);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    refs,
  );
}

export * from "@cinpecan/deponder-dom";
