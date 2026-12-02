import {
  DeponderDefaults,
  DeponderRubberInsets,
  resolveRubberPhysics,
  type DeponderArrowMode,
  type DeponderRubberInsetsSpec,
  type RubberPhysicsOptions,
} from "@cinpecan/deponder-core";
import { insetsEqual, rubberPhysicsEqual } from "./equality.js";
import { DeponderRubberGeometryMath } from "./geometry.js";
import type {
  DeponderDefaultRubberHandle,
  DeponderDefaultRubberOptions,
  DeponderHandle,
  DeponderRootController,
  DeponderRubberOptions,
  DeponderRubberStyleOptions,
  RubberVisualSlot,
} from "./types.js";

const SVG_NS = "http://www.w3.org/2000/svg";

const DEFAULT_LINE_COLOR = "#737d94";
const DEFAULT_LABEL_COLOR = "currentColor";
const DEFAULT_LABEL_BG = "transparent";

function resolveStyle(style?: DeponderRubberStyleOptions): Required<DeponderRubberStyleOptions> {
  const lineThickness = style?.lineThickness ?? DeponderDefaults.Rubber.DEFAULT_THICKNESS_DP;
  const arrowSize = style?.arrowSize ?? DeponderDefaults.Rubber.DEFAULT_ARROW_SIZE_DP;
  const labelTextSize = style?.labelTextSize ?? DeponderDefaults.Rubber.DEFAULT_LABEL_TEXT_SIZE_SP;
  if (!(Number.isFinite(lineThickness) && lineThickness >= 0)) {
    throw new RangeError(`lineThickness must be >= 0, got ${lineThickness}`);
  }
  if (!(Number.isFinite(arrowSize) && arrowSize >= 0)) {
    throw new RangeError(`arrowSize must be >= 0, got ${arrowSize}`);
  }
  if (!(Number.isFinite(labelTextSize) && labelTextSize > 0)) {
    throw new RangeError(`labelTextSize must be > 0, got ${labelTextSize}`);
  }
  return {
    lineColor: style?.lineColor ?? DEFAULT_LINE_COLOR,
    lineThickness,
    arrowSize,
    labelColor: style?.labelColor ?? DEFAULT_LABEL_COLOR,
    labelTextSize,
    labelBackgroundColor: style?.labelBackgroundColor ?? DEFAULT_LABEL_BG,
  };
}

function styleEqual(
  a: Required<DeponderRubberStyleOptions>,
  b: Required<DeponderRubberStyleOptions>,
): boolean {
  return (
    a.lineColor === b.lineColor &&
    a.lineThickness === b.lineThickness &&
    a.arrowSize === b.arrowSize &&
    a.labelColor === b.labelColor &&
    a.labelTextSize === b.labelTextSize &&
    a.labelBackgroundColor === b.labelBackgroundColor
  );
}

function createArrowSvg(doc: Document, pointsRight: boolean, fill: string): SVGSVGElement {
  const svg = doc.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 10 10");
  svg.setAttribute("preserveAspectRatio", "none");
  svg.style.position = "absolute";
  svg.style.left = "50%";
  svg.style.top = "50%";
  svg.style.overflow = "visible";
  svg.style.pointerEvents = "none";

  const polygon = doc.createElementNS(SVG_NS, "polygon");
  polygon.setAttribute("points", pointsRight ? "10,5 0,0 0,10" : "0,5 10,0 10,10");
  polygon.setAttribute("fill", fill);
  svg.appendChild(polygon);
  return svg;
}

function isTransparentColor(color: string): boolean {
  const normalized = color.trim().toLowerCase();
  return (
    normalized === "" ||
    normalized === "transparent" ||
    normalized === "rgba(0, 0, 0, 0)" ||
    normalized === "rgba(0,0,0,0)"
  );
}

function isOpaqueCssColor(color: string): boolean {
  const normalized = color.trim().toLowerCase();
  if (normalized === "transparent") return false;
  const rgbaMatch = normalized.match(/rgba?\([^)]+[,/]\s*([0-9.]+)\s*\)$/);
  if (rgbaMatch) {
    return Number(rgbaMatch[1]) >= 0.999;
  }
  return true;
}

export function createDefaultRubber(
  controller: DeponderRootController,
  initialOptions: DeponderDefaultRubberOptions,
): DeponderDefaultRubberHandle {
  const doc = controller.element.ownerDocument;
  const mountTarget = initialOptions.mountTarget ?? controller.element;

  let currentStartId = initialOptions.startId;
  let currentEndId = initialOptions.endId;
  let currentLabel = initialOptions.label ?? "";
  let currentArrowMode: DeponderArrowMode = initialOptions.arrowMode ?? "none";
  let currentRawPhysics: RubberPhysicsOptions | undefined = initialOptions.physics;
  let currentResolvedPhysics = resolveRubberPhysics(initialOptions.physics);
  let currentInsets: DeponderRubberInsetsSpec =
    initialOptions.insets ?? DeponderRubberInsets.Default;
  let currentStyle = resolveStyle(initialOptions.style);

  const container = doc.createElement("div");
  container.className = "deponder-default-rubber";
  container.setAttribute("data-deponder-internal", "");
  container.style.position = "absolute";
  container.style.left = "0px";
  container.style.top = "0px";
  container.style.pointerEvents = "none";
  container.style.userSelect = "none";
  container.style.transformOrigin = "center center";
  container.style.zIndex = "-1";
  container.style.opacity = "0";

  const stemEl = doc.createElement("div");
  stemEl.style.position = "absolute";
  stemEl.style.left = "50%";
  stemEl.style.top = "50%";
  stemEl.style.pointerEvents = "none";

  const startArrowEl = createArrowSvg(doc, false, currentStyle.lineColor);
  const endArrowEl = createArrowSvg(doc, true, currentStyle.lineColor);

  const labelEl = doc.createElement("span");
  labelEl.style.position = "absolute";
  labelEl.style.left = "50%";
  labelEl.style.top = "50%";
  labelEl.style.whiteSpace = "nowrap";
  labelEl.style.fontWeight = "500";
  labelEl.style.lineHeight = "1.2";
  labelEl.style.pointerEvents = "none";

  container.appendChild(stemEl);
  container.appendChild(startArrowEl);
  container.appendChild(endArrowEl);
  container.appendChild(labelEl);
  mountTarget.appendChild(container);

  let measuredPillW = 0;
  let measuredPillH = 0;
  let containerW = 4;
  let containerH = 4;

  function applyStaticStylesAndMeasure(): void {
    if (currentStyle.lineThickness <= 0) {
      stemEl.style.display = "none";
    } else {
      stemEl.style.display = "block";
      stemEl.style.backgroundColor = currentStyle.lineColor;
      stemEl.style.height = `${currentStyle.lineThickness}px`;
    }

    const startPoly = startArrowEl.firstElementChild;
    const endPoly = endArrowEl.firstElementChild;
    startPoly?.setAttribute("fill", currentStyle.lineColor);
    endPoly?.setAttribute("fill", currentStyle.lineColor);

    if (currentLabel.length > 0) {
      if (labelEl.textContent !== currentLabel) {
        labelEl.textContent = currentLabel;
      }
      labelEl.style.display = "inline-block";
      labelEl.style.fontSize = `${currentStyle.labelTextSize}px`;
      labelEl.style.color = currentStyle.labelColor;
      const hasBg = !isTransparentColor(currentStyle.labelBackgroundColor);
      labelEl.style.backgroundColor = hasBg ? currentStyle.labelBackgroundColor : "";
      labelEl.style.padding = hasBg ? "2px 6px" : "0px";
      labelEl.style.borderRadius = hasBg ? "9999px" : "";

      const rect = labelEl.getBoundingClientRect();
      measuredPillW =
        labelEl.offsetWidth || rect.width || currentLabel.length * currentStyle.labelTextSize * 0.6;
      measuredPillH =
        labelEl.offsetHeight || rect.height || currentStyle.labelTextSize * 1.25;
    } else {
      if (labelEl.textContent !== "") {
        labelEl.textContent = "";
      }
      labelEl.style.display = "none";
      measuredPillW = 0;
      measuredPillH = 0;
    }

    const hasStart = DeponderRubberGeometryMath.isStartArrowEnabled(
      currentArrowMode,
      currentInsets,
    );
    const hasEnd = DeponderRubberGeometryMath.isEndArrowEnabled(
      currentArrowMode,
      currentInsets,
    );
    const arrowHeight =
      currentStyle.arrowSize * DeponderRubberGeometryMath.arrowHeightRatio;
    const arrowFootprint =
      (hasStart ? currentStyle.arrowSize : 0) + (hasEnd ? currentStyle.arrowSize : 0);
    const labelOffset = DeponderDefaults.Rubber.DEFAULT_LABEL_OFFSET_DP;

    containerW = Math.max(4, arrowFootprint, measuredPillW);
    containerH = Math.max(
      currentStyle.lineThickness,
      arrowHeight,
      measuredPillH > 0
        ? currentStyle.lineThickness + (labelOffset + measuredPillH) * 2
        : currentStyle.lineThickness,
    );

    container.style.width = `${containerW}px`;
    container.style.height = `${containerH}px`;

    if (currentLabel.length > 0) {
      const pillOffsetY = -(
        currentStyle.lineThickness * 0.5 +
        labelOffset +
        measuredPillH * 0.5
      );
      labelEl.style.translate = `-50% calc(-50% + ${pillOffsetY}px) 0px`;
    } else {
      labelEl.style.translate = "";
    }
  }

  function renderPose(slot: RubberVisualSlot): void {
    const spanLen = slot.spanLength;
    const active = slot.visible && spanLen > 0 && slot.effectiveScale > 0;

    if (!active) {
      if (container.style.opacity !== "0") {
        container.style.opacity = "0";
      }
      return;
    }

    const tx = slot.centerX - containerW * 0.5;
    const ty = slot.centerY - containerH * 0.5;
    container.style.opacity = "1";
    container.style.translate = `${tx}px ${ty}px 0px`;
    container.style.rotate = `${slot.rotationDeg}deg`;
    container.style.scale =
      Math.abs(slot.effectiveScale - 1) < 1e-4 ? "" : String(slot.effectiveScale);

    const hasStartArrow = DeponderRubberGeometryMath.isStartArrowEnabled(
      currentArrowMode,
      currentInsets,
    );
    const hasEndArrow = DeponderRubberGeometryMath.isEndArrowEnabled(
      currentArrowMode,
      currentInsets,
    );
    const arrowLength = currentStyle.arrowSize;
    const arrowHeight = arrowLength * DeponderRubberGeometryMath.arrowHeightRatio;
    const localSpan = slot.effectiveScale > 1e-4 ? spanLen / slot.effectiveScale : 0;

    const arrScale = DeponderRubberGeometryMath.computeArrowScale(
      localSpan,
      arrowLength,
      hasStartArrow,
      hasEndArrow,
    );
    const effArrowW = arrowLength * arrScale;
    const effArrowH = arrowHeight * arrScale;
    const opaqueLine = isOpaqueCssColor(currentStyle.lineColor);

    const sInset = hasStartArrow
      ? DeponderRubberGeometryMath.computeArrowStemInset(
          effArrowW,
          effArrowH,
          currentStyle.lineThickness,
          opaqueLine,
        )
      : 0;
    const eInset = hasEndArrow
      ? DeponderRubberGeometryMath.computeArrowStemInset(
          effArrowW,
          effArrowH,
          currentStyle.lineThickness,
          opaqueLine,
        )
      : 0;
    const stemLen = Math.max(0, localSpan - sInset - eInset);

    if (currentStyle.lineThickness > 0) {
      stemEl.style.display = "block";
      stemEl.style.width = `${stemLen}px`;
      stemEl.style.height = `${currentStyle.lineThickness}px`;
      const stemShiftX = (sInset - eInset) * 0.5;
      stemEl.style.translate = `calc(-50% + ${stemShiftX}px) -50% 0px`;
    } else {
      stemEl.style.display = "none";
    }

    if (hasStartArrow && effArrowW > 0 && effArrowH > 0) {
      startArrowEl.style.display = "block";
      startArrowEl.style.width = `${effArrowW}px`;
      startArrowEl.style.height = `${effArrowH}px`;
      const startShiftX = -localSpan * 0.5 + effArrowW * 0.5;
      startArrowEl.style.translate = `calc(-50% + ${startShiftX}px) -50% 0px`;
    } else {
      startArrowEl.style.display = "none";
    }

    if (hasEndArrow && effArrowW > 0 && effArrowH > 0) {
      endArrowEl.style.display = "block";
      endArrowEl.style.width = `${effArrowW}px`;
      endArrowEl.style.height = `${effArrowH}px`;
      const endShiftX = localSpan * 0.5 - effArrowW * 0.5;
      endArrowEl.style.translate = `calc(-50% + ${endShiftX}px) -50% 0px`;
    } else {
      endArrowEl.style.display = "none";
    }
  }

  applyStaticStylesAndMeasure();

  let rubberHandle: DeponderHandle<DeponderRubberOptions> | null = controller.rubber(container, {
    startId: currentStartId,
    endId: currentEndId,
    physics: currentRawPhysics,
    insets: currentInsets,
    explicitNonStretchedWidth: containerW,
    explicitAdaptiveContentWidth: currentLabel.length === 0 ? 0 : measuredPillW,
    onPoseUpdate: renderPose,
  });

  let destroyed = false;
  const destroy = (): void => {
    if (destroyed) return;
    destroyed = true;
    rubberHandle?.destroy();
    rubberHandle = null;
    container.remove();
  };

  const fn = (() => {
    destroy();
  }) as DeponderDefaultRubberHandle;

  Object.defineProperty(fn, "element", {
    value: container,
    enumerable: true,
  });

  fn.update = (next) => {
    if (destroyed) return;
    const nextStartId = next.startId;
    const nextEndId = next.endId;
    const nextLabel = next.label ?? "";
    const nextArrowMode: DeponderArrowMode = next.arrowMode ?? "none";
    const nextResolvedPhysics = resolveRubberPhysics(next.physics);
    const nextInsets = next.insets ?? DeponderRubberInsets.Default;
    const nextStyle = resolveStyle(next.style);

    if (
      nextStartId === currentStartId &&
      nextEndId === currentEndId &&
      nextLabel === currentLabel &&
      nextArrowMode === currentArrowMode &&
      rubberPhysicsEqual(nextResolvedPhysics, currentResolvedPhysics) &&
      insetsEqual(nextInsets, currentInsets) &&
      styleEqual(nextStyle, currentStyle)
    ) {
      return;
    }

    const prevStartId = currentStartId;
    const prevEndId = currentEndId;
    const prevLabel = currentLabel;
    const prevArrowMode = currentArrowMode;
    const prevRawPhysics = currentRawPhysics;
    const prevResolvedPhysics = currentResolvedPhysics;
    const prevInsets = currentInsets;
    const prevStyle = currentStyle;

    currentStartId = nextStartId;
    currentEndId = nextEndId;
    currentLabel = nextLabel;
    currentArrowMode = nextArrowMode;
    currentRawPhysics = next.physics;
    currentResolvedPhysics = nextResolvedPhysics;
    currentInsets = nextInsets;
    currentStyle = nextStyle;

    applyStaticStylesAndMeasure();
    try {
      rubberHandle?.update({
        startId: currentStartId,
        endId: currentEndId,
        physics: currentRawPhysics,
        insets: currentInsets,
        explicitNonStretchedWidth: containerW,
        explicitAdaptiveContentWidth: currentLabel.length === 0 ? 0 : measuredPillW,
        onPoseUpdate: renderPose,
      });
    } catch (err) {
      currentStartId = prevStartId;
      currentEndId = prevEndId;
      currentLabel = prevLabel;
      currentArrowMode = prevArrowMode;
      currentRawPhysics = prevRawPhysics;
      currentResolvedPhysics = prevResolvedPhysics;
      currentInsets = prevInsets;
      currentStyle = prevStyle;
      applyStaticStylesAndMeasure();
      throw err;
    }
  };

  fn.destroy = destroy;
  return fn;
}
