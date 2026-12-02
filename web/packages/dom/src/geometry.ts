import {
  type DeponderArrowMode,
  type DeponderRubberInsetsSpec,
} from "@cinpecan/deponder-core";

export const DeponderStretchMath = {
  computeStretchScaleX(
    lengthPx: number,
    widthPx: number,
    parentScale: number,
  ): number {
    if (widthPx <= 0 || parentScale <= 1e-4 || lengthPx <= 0) return 0;
    return lengthPx / (widthPx * parentScale);
  },

  computeChildStretchCenterAlignTx(
    rubberWidthPx: number,
    childLeftInRubberPx: number,
    childWidthPx: number,
  ): number {
    return rubberWidthPx * 0.5 - (childLeftInRubberPx + childWidthPx * 0.5);
  },
} as const;

export const DeponderRubberGeometryMath = {
  arrowHeightRatio: 1.35,
  arrowStemInsetRatio: 0.75,

  isStartArrowEnabled(
    arrowMode: DeponderArrowMode,
    insets: DeponderRubberInsetsSpec,
  ): boolean {
    return (
      (arrowMode === "start" || arrowMode === "both") &&
      insets.start.mode !== "none"
    );
  },

  isEndArrowEnabled(
    arrowMode: DeponderArrowMode,
    insets: DeponderRubberInsetsSpec,
  ): boolean {
    return (
      (arrowMode === "end" || arrowMode === "both") &&
      insets.end.mode !== "none"
    );
  },

  computeArrowScale(
    localSpan: number,
    arrowLength: number,
    hasStart: boolean,
    hasEnd: boolean,
  ): number {
    if (arrowLength <= 0 || localSpan <= 0) return 0;
    const minSpan = (hasStart ? arrowLength : 0) + (hasEnd ? arrowLength : 0);
    if (minSpan > 0 && localSpan < minSpan) {
      return Math.max(0, Math.min(1, localSpan / minSpan));
    }
    return 1;
  },

  computeArrowStemInset(
    effArrowWidth: number,
    effArrowHeight: number,
    lineThickness: number,
    isOpaqueLine: boolean = true,
  ): number {
    if (effArrowWidth <= 0) return 0;
    if (!isOpaqueLine) return effArrowWidth;
    const heightAtInset = effArrowHeight * this.arrowStemInsetRatio;
    if (lineThickness <= heightAtInset * 0.9) {
      return effArrowWidth * this.arrowStemInsetRatio;
    }
    return effArrowWidth;
  },
} as const;
