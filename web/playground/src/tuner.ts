import { DeponderDefaults, DeponderPresets } from "@cinpecan/deponder-dom";
import { t, type Locale } from "./i18n.js";
import type {
  PhysicsSettings,
  PlatformId,
  PlaygroundIntent,
  SelectedPlanetViewModel,
  TunerViewModel,
} from "./types.js";

function presetEnumName(preset: PhysicsSettings["preset"]): string {
  switch (preset) {
    case "crisp":
      return "Crisp";
    case "galaxyInfinite":
      return "GalaxyInfinite";
    default:
      return "Balanced";
  }
}

function normalizeZero(n: number): number {
  return Math.abs(n) < 0.005 ? 0 : n;
}

function formatUnit(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

function formatInsetsExpr(s: PhysicsSettings, lang: "kotlin" | "swift" | "ts"): string {
  const fixedGap = Math.max(1, s.insetGapDp);
  if (lang === "swift") {
    if (s.insetMode === "none") return ".none";
    if (s.insetMode === "fixed") return `.fixed(insetDp: ${fixedGap})`;
    return s.insetGapDp === 4 ? ".default" : `.contour(gapDp: ${s.insetGapDp})`;
  }
  const suffix = lang === "kotlin" ? "f" : "";
  if (s.insetMode === "none") return "DeponderRubberInsets.None";
  if (s.insetMode === "fixed") return `DeponderRubberInsets.fixed(${fixedGap}${suffix})`;
  return s.insetGapDp === 4
    ? "DeponderRubberInsets.Default"
    : `DeponderRubberInsets.contour(${s.insetGapDp}${suffix})`;
}

function generatePlanetSnippet(
  platform: PlatformId,
  s: PhysicsSettings,
  planet: SelectedPlanetViewModel,
): string[] {
  const presetKt = presetEnumName(s.preset);
  const presetDefault = DeponderPresets[s.preset];
  const p = planet.physics;
  const normalizedElasticity = normalizeZero(p.elasticity);

  const massChanged = Math.abs(p.mass - DeponderDefaults.Planet.MASS) > 0.01;
  const isInfinite = p.repulsionRadiusDp < 0;
  const repChanged = isInfinite
    ? presetDefault.planetRepulsionDp >= 0
    : Math.abs(p.repulsionRadiusDp - presetDefault.planetRepulsionDp) > 0.5;
  const elastChanged = Math.abs(normalizedElasticity - presetDefault.planetElasticity) > 0.01;

  const massStr = p.mass.toFixed(1);
  const repDpRounded = Math.round(p.repulsionRadiusDp);
  const elastStr = normalizedElasticity.toFixed(2);

  if (platform === "kotlin") {
    const repArg = isInfinite ? "DeponderDefaults.INFINITE_RANGE" : `${repDpRounded}f`;
    const lines = [
      `// Planet "${planet.displayName}" · com.cinpe.deponder.core.*`,
      `val preset = DeponderDefaults.Presets.${presetKt}`,
      `val planetPhysics = PlanetPhysics.fromPreset(preset)`,
    ];
    if (massChanged) lines.push(`    .withMass(${massStr}f)`);
    if (repChanged) lines.push(`    .withRepulsionRadiusDp(${repArg})`);
    if (elastChanged) lines.push(`    .withElasticity(${elastStr}f)`);
    if (p.pinned) lines.push(`    .withPinned(true)`);
    return lines;
  }

  if (platform === "swift") {
    const swiftPreset =
      s.preset === "crisp" ? "crisp" : s.preset === "galaxyInfinite" ? "galaxyInfinite" : "balanced";
    const repArg = isInfinite ? "DeponderDefaults.shared.INFINITE_RANGE" : `${repDpRounded}`;
    const lines = [
      `// Planet "${planet.displayName}" · import Deponder`,
      `let preset = DeponderDefaults.Presets.${swiftPreset}`,
      `let planetPhysics = PlanetPhysics.fromPreset(preset)`,
    ];
    if (massChanged) lines.push(`    .withMass(mass: ${massStr})`);
    if (repChanged) lines.push(`    .withRepulsionRadiusDp(repulsionRadiusDp: ${repArg})`);
    if (elastChanged) lines.push(`    .withElasticity(elasticity: ${elastStr})`);
    if (p.pinned) lines.push(`    .withPinned(pinned: true)`);
    return lines;
  }

  const repArg = isInfinite ? "DeponderDefaults.INFINITE_RANGE" : `${repDpRounded}`;
  const header = `// Planet "${planet.displayName}" · @cinpecan/deponder-dom`;
  const presetLine = `const preset = DeponderPresets.${s.preset};`;
  if (!massChanged && !repChanged && !elastChanged && !p.pinned) {
    return [header, presetLine, `const planetPhysics = planetPhysicsFromPreset(preset);`];
  }
  const fields: string[] = [];
  if (massChanged) fields.push(`  mass: ${massStr},`);
  if (repChanged) fields.push(`  repulsionRadiusDp: ${repArg},`);
  if (elastChanged) fields.push(`  elasticity: ${elastStr},`);
  if (p.pinned) fields.push(`  pinned: true,`);
  return [
    header,
    presetLine,
    `const planetPhysics = {`,
    `  ...planetPhysicsFromPreset(preset),`,
    ...fields,
    `};`,
  ];
}

export function generateSnippet(
  platform: PlatformId,
  s: PhysicsSettings,
  selectedPlanet: SelectedPlanetViewModel | null = null,
): string[] {
  if (selectedPlanet) {
    return generatePlanetSnippet(platform, s, selectedPlanet);
  }

  const presetKt = presetEnumName(s.preset);
  const presetDefault = DeponderPresets[s.preset];
  const dampingChanged = Math.abs(s.airDamping - presetDefault.airDamping) > 0.01;
  const scaleChanged = Math.abs(s.scale - 1.0) > 0.005;
  const elastChanged = Math.abs(s.rubberElasticity - presetDefault.rubberElasticity) > 0.01;
  const dampingStr = s.airDamping.toFixed(2);
  const scaleStr = s.scale.toFixed(2);
  const elastStr = s.rubberElasticity.toFixed(2);

  if (platform === "kotlin") {
    const header = "// com.cinpe.deponder.core.*";
    const presetLine = `val preset = DeponderDefaults.Presets.${presetKt}`;
    const rootLines = [`val rootPhysics = RootPhysics.fromPreset(preset)`];
    if (dampingChanged) rootLines.push(`    .withAirDamping(${dampingStr}f)`);
    if (scaleChanged) rootLines.push(`    .withScaleBounds(${scaleStr}f, 0.5f, 1.5f)`);
    const planetLine = `val planetPhysics = PlanetPhysics.fromPreset(preset)`;
    const rubberLines = elastChanged
      ? [`val rubberPhysics = RubberPhysics.fromPreset(preset)`, `    .withElasticity(${elastStr}f)`]
      : [`val rubberPhysics = RubberPhysics.fromPreset(preset)`];
    const insetsLine = `val insets = ${formatInsetsExpr(s, "kotlin")}`;
    return [header, presetLine, ...rootLines, planetLine, ...rubberLines, insetsLine];
  }

  if (platform === "swift") {
    const header = "// import Deponder";
    const swiftPreset =
      s.preset === "crisp" ? "crisp" : s.preset === "galaxyInfinite" ? "galaxyInfinite" : "balanced";
    const presetLine = `let preset = DeponderDefaults.Presets.${swiftPreset}`;
    const rootLines = [`let rootPhysics = RootPhysics.fromPreset(preset)`];
    if (dampingChanged) rootLines.push(`    .withAirDamping(airDamping: ${dampingStr})`);
    if (scaleChanged) rootLines.push(`    .withScaleBounds(initScale: ${scaleStr}, minScale: 0.5, maxScale: 1.5)`);
    const planetLine = `let planetPhysics = PlanetPhysics.fromPreset(preset)`;
    const rubberLines = elastChanged
      ? [
          `let rubberPhysics = RubberPhysics.fromPreset(preset)`,
          `    .withElasticity(elasticity: ${elastStr})`,
        ]
      : [`let rubberPhysics = RubberPhysics.fromPreset(preset)`];
    const insetsLine = `let insets: DeponderRubberInsets = ${formatInsetsExpr(s, "swift")}`;
    return [header, presetLine, ...rootLines, planetLine, ...rubberLines, insetsLine];
  }

  const header = "// @cinpecan/deponder-dom";
  const presetLine = `const preset = DeponderPresets.${s.preset};`;
  const rootLines =
    !dampingChanged && !scaleChanged
      ? [`const rootPhysics = rootPhysicsFromPreset(preset);`]
      : [
          `const rootPhysics = {`,
          `  ...rootPhysicsFromPreset(preset),`,
          ...(dampingChanged ? [`  airDamping: ${dampingStr},`] : []),
          ...(scaleChanged ? [`  initScale: ${scaleStr},`] : []),
          `};`,
        ];
  const planetLine = `const planetPhysics = planetPhysicsFromPreset(preset);`;
  const rubberLines = elastChanged
    ? [
        `const rubberPhysics = {`,
        `  ...rubberPhysicsFromPreset(preset),`,
        `  elasticity: ${elastStr},`,
        `};`,
      ]
    : [`const rubberPhysics = rubberPhysicsFromPreset(preset);`];
  const insetsLine = `const insets = ${formatInsetsExpr(s, "ts")};`;
  return [header, presetLine, ...rootLines, planetLine, ...rubberLines, insetsLine];
}

const TOKEN_REGEX =
  /(\/\/.*$)|("(?:[^"\\]|\\.)*")|\b(val|var|let|const|true|false)\b|\b(RootPhysics|PlanetPhysics|RubberPhysics|DeponderDefaults|Presets|INFINITE_RANGE|DeponderPresets|DeponderRubberInsets|Balanced|Crisp|GalaxyInfinite|Default|None)\b|((?<![\w.])-?\d+(?:\.\d+)?f?\b)/g;

function appendHighlightedLine(container: HTMLElement, line: string): void {
  if (line.length === 0) {
    container.appendChild(document.createTextNode(" "));
    return;
  }
  TOKEN_REGEX.lastIndex = 0;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = TOKEN_REGEX.exec(line)) !== null) {
    if (match.index > lastIndex) {
      container.appendChild(document.createTextNode(line.slice(lastIndex, match.index)));
    }
    const token = match[0];
    let cls = "tok-num";
    if (match[1]) cls = "tok-cmt";
    else if (match[2]) cls = "tok-str";
    else if (match[3]) cls = "tok-kw";
    else if (match[4]) cls = "tok-type";
    const span = document.createElement("span");
    span.className = cls;
    span.textContent = token;
    container.appendChild(span);
    lastIndex = TOKEN_REGEX.lastIndex;
  }
  if (lastIndex < line.length) {
    container.appendChild(document.createTextNode(line.slice(lastIndex)));
  }
}

export class LivePhysicsTuner {
  private readonly panel: HTMLElement;
  private readonly btnToggle: HTMLButtonElement;
  private readonly btnReset: HTMLButtonElement;
  private readonly btnClose: HTMLButtonElement;
  private readonly worldHead: HTMLElement;
  private readonly planetHead: HTMLElement;
  private readonly btnBackWorld: HTMLButtonElement;
  private readonly planetTitleEl: HTMLElement;
  private readonly worldControlsEl: HTMLElement;
  private readonly planetControlsEl: HTMLElement;
  private readonly mobileTabs: NodeListOf<HTMLButtonElement>;

  private readonly presetBtns: NodeListOf<HTMLButtonElement>;
  private readonly presetHintEl: HTMLElement;
  private readonly sliderDamping: HTMLInputElement;
  private readonly valDamping: HTMLElement;
  private readonly sliderScale: HTMLInputElement;
  private readonly valScale: HTMLElement;
  private readonly sliderElasticity: HTMLInputElement;
  private readonly valElasticity: HTMLElement;
  private readonly insetModeBtns: NodeListOf<HTMLButtonElement>;
  private readonly rowInsetGap: HTMLElement;
  private readonly labelGap: HTMLElement;
  private readonly sliderGap: HTMLInputElement;
  private readonly valGap: HTMLElement;
  private readonly swatchBtns: NodeListOf<HTMLButtonElement>;

  private readonly planetPinBtns: NodeListOf<HTMLButtonElement>;
  private readonly sliderPlanetMass: HTMLInputElement;
  private readonly valPlanetMass: HTMLElement;
  private readonly planetRangeBtns: NodeListOf<HTMLButtonElement>;
  private readonly rowPlanetRadius: HTMLElement;
  private readonly sliderPlanetRadius: HTMLInputElement;
  private readonly valPlanetRadius: HTMLElement;
  private readonly rowPlanetElasticity: HTMLElement;
  private readonly sliderPlanetElasticity: HTMLInputElement;
  private readonly valPlanetElasticity: HTMLElement;
  private readonly btnDeletePlanet: HTMLButtonElement;

  private readonly codeTabs: NodeListOf<HTMLButtonElement>;
  private readonly codeLinesEl: HTMLElement;
  private readonly btnCopy: HTMLButtonElement;
  private readonly docsLink: HTMLAnchorElement;
  private readonly metaEl: HTMLElement;

  // View-local ephemeral presentation state (not domain state)
  private activePlatform: PlatformId = "kotlin";
  private prevRenderedLines: Map<PlatformId, string[]> = new Map();
  private prevContextKey: string = "world";
  private copyTimer: number | null = null;
  private lastLocale: Locale | null = null;
  private lastViewModel: TunerViewModel | null = null;

  private readonly onIntent: (intent: PlaygroundIntent) => void;
  private readonly onNotify: (msg: string) => void;

  constructor(
    onIntent: (intent: PlaygroundIntent) => void,
    onNotify: (msg: string) => void,
  ) {
    this.onIntent = onIntent;
    this.onNotify = onNotify;

    this.panel = document.getElementById("tuner-panel")!;
    this.btnToggle = document.getElementById("btn-tuner") as HTMLButtonElement;
    this.btnReset = document.getElementById("btn-reset-tuner") as HTMLButtonElement;
    this.btnClose = document.getElementById("btn-close-tuner") as HTMLButtonElement;
    this.worldHead = document.getElementById("tuner-world-head")!;
    this.planetHead = document.getElementById("tuner-planet-head")!;
    this.btnBackWorld = document.getElementById("btn-back-world") as HTMLButtonElement;
    this.planetTitleEl = document.getElementById("tuner-planet-title")!;
    this.worldControlsEl = document.getElementById("world-controls")!;
    this.planetControlsEl = document.getElementById("planet-controls")!;
    this.mobileTabs = document.querySelectorAll(".tuner-mobile-tab[data-mobile-tab]");

    this.presetBtns = document.querySelectorAll("#preset-group [data-preset]");
    this.presetHintEl = document.getElementById("preset-hint")!;
    this.sliderDamping = document.getElementById("slider-damping") as HTMLInputElement;
    this.valDamping = document.getElementById("val-damping")!;
    this.sliderScale = document.getElementById("slider-scale") as HTMLInputElement;
    this.valScale = document.getElementById("val-scale")!;
    this.sliderElasticity = document.getElementById("slider-elasticity") as HTMLInputElement;
    this.valElasticity = document.getElementById("val-elasticity")!;
    this.insetModeBtns = document.querySelectorAll("#inset-mode-group [data-inset-mode]");
    this.rowInsetGap = document.getElementById("row-inset-gap")!;
    this.labelGap = document.getElementById("label-gap")!;
    this.sliderGap = document.getElementById("slider-gap") as HTMLInputElement;
    this.valGap = document.getElementById("val-gap")!;
    this.swatchBtns = document.querySelectorAll("#accent-swatch-group [data-accent]");

    this.planetPinBtns = document.querySelectorAll("#planet-pin-group [data-planet-pin]");
    this.sliderPlanetMass = document.getElementById("slider-planet-mass") as HTMLInputElement;
    this.valPlanetMass = document.getElementById("val-planet-mass")!;
    this.planetRangeBtns = document.querySelectorAll("#planet-range-group [data-planet-range]");
    this.rowPlanetRadius = document.getElementById("row-planet-radius")!;
    this.sliderPlanetRadius = document.getElementById("slider-planet-radius") as HTMLInputElement;
    this.valPlanetRadius = document.getElementById("val-planet-radius")!;
    this.rowPlanetElasticity = document.getElementById("row-planet-elasticity")!;
    this.sliderPlanetElasticity = document.getElementById("slider-planet-elasticity") as HTMLInputElement;
    this.valPlanetElasticity = document.getElementById("val-planet-elasticity")!;
    this.btnDeletePlanet = document.getElementById("btn-delete-planet") as HTMLButtonElement;

    this.codeTabs = document.querySelectorAll(".code-tabs [data-platform]");
    this.codeLinesEl = document.getElementById("code-lines")!;
    this.btnCopy = document.getElementById("btn-copy-code") as HTMLButtonElement;
    this.docsLink = document.getElementById("link-docs-guide") as HTMLAnchorElement;
    this.metaEl = document.getElementById("tuner-meta")!;

    this.bindEvents();
  }

  private bindEvents(): void {
    this.btnToggle.addEventListener("click", () => {
      const open = !this.lastViewModel?.open;
      this.onIntent({ type: "setTunerOpen", open });
    });
    this.btnClose.addEventListener("click", () => {
      this.onIntent({ type: "setTunerOpen", open: false });
    });
    this.btnBackWorld.addEventListener("click", () => {
      this.onIntent({ type: "selectNode", id: null });
    });
    this.btnReset.addEventListener("click", () => {
      const selectedId = this.lastViewModel?.selectedPlanet?.id;
      if (selectedId) {
        this.onIntent({ type: "resetPlanet", id: selectedId });
      } else {
        this.onIntent({ type: "resetPhysics" });
      }
    });

    this.mobileTabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        const nextTab = tab.dataset.mobileTab === "code" ? "code" : "controls";
        this.panel.setAttribute("data-mobile-tab", nextTab);
        this.mobileTabs.forEach((btn) => {
          const active = btn.dataset.mobileTab === nextTab;
          btn.classList.toggle("active", active);
          btn.setAttribute("aria-selected", String(active));
        });
      });
    });

    this.presetBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        this.onIntent({
          type: "selectPreset",
          preset: btn.dataset.preset as PhysicsSettings["preset"],
        });
      });
    });

    this.sliderDamping.addEventListener("input", () => {
      this.onIntent({
        type: "setPhysicsParam",
        key: "airDamping",
        value: Number(this.sliderDamping.value),
      });
    });
    this.sliderScale.addEventListener("input", () => {
      this.onIntent({
        type: "setPhysicsParam",
        key: "scale",
        value: Number(this.sliderScale.value),
      });
    });
    this.sliderElasticity.addEventListener("input", () => {
      this.onIntent({
        type: "setPhysicsParam",
        key: "rubberElasticity",
        value: Number(this.sliderElasticity.value),
      });
    });

    this.valDamping.addEventListener("dblclick", () => {
      this.onIntent({ type: "resetPhysicsParam", param: "airDamping" });
    });
    this.valScale.addEventListener("dblclick", () => {
      this.onIntent({ type: "resetPhysicsParam", param: "scale" });
    });
    this.valElasticity.addEventListener("dblclick", () => {
      this.onIntent({ type: "resetPhysicsParam", param: "rubberElasticity" });
    });
    this.valGap.addEventListener("dblclick", () => {
      this.onIntent({ type: "resetPhysicsParam", param: "insetGapDp" });
    });

    this.insetModeBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        this.onIntent({
          type: "setPhysicsParam",
          key: "insetMode",
          value: btn.dataset.insetMode as PhysicsSettings["insetMode"],
        });
      });
    });

    this.sliderGap.addEventListener("input", () => {
      this.onIntent({
        type: "setPhysicsParam",
        key: "insetGapDp",
        value: Number(this.sliderGap.value),
      });
    });

    this.swatchBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        this.onIntent({
          type: "setAccent",
          accent: btn.dataset.accent as TunerViewModel["accent"],
        });
      });
    });

    // Per-planet inspector controls
    this.planetPinBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const selectedId = this.lastViewModel?.selectedPlanet?.id;
        if (!selectedId) return;
        this.onIntent({
          type: "setPlanetParam",
          id: selectedId,
          key: "pinned",
          value: btn.dataset.planetPin === "true",
        });
      });
    });
    this.sliderPlanetMass.addEventListener("input", () => {
      const selectedId = this.lastViewModel?.selectedPlanet?.id;
      if (!selectedId) return;
      this.onIntent({
        type: "setPlanetParam",
        id: selectedId,
        key: "mass",
        value: Number(this.sliderPlanetMass.value),
      });
    });
    this.planetRangeBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const selectedId = this.lastViewModel?.selectedPlanet?.id;
        if (!selectedId) return;
        this.onIntent({
          type: "setPlanetRangeMode",
          id: selectedId,
          mode: btn.dataset.planetRange === "infinite" ? "infinite" : "finite",
        });
      });
    });
    this.sliderPlanetRadius.addEventListener("input", () => {
      const selectedId = this.lastViewModel?.selectedPlanet?.id;
      if (!selectedId) return;
      this.onIntent({
        type: "setPlanetParam",
        id: selectedId,
        key: "repulsionRadiusDp",
        value: Number(this.sliderPlanetRadius.value),
      });
    });
    this.sliderPlanetElasticity.addEventListener("input", () => {
      const selectedId = this.lastViewModel?.selectedPlanet?.id;
      if (!selectedId) return;
      this.onIntent({
        type: "setPlanetParam",
        id: selectedId,
        key: "elasticity",
        value: Number(this.sliderPlanetElasticity.value),
      });
    });

    this.valPlanetMass.addEventListener("dblclick", () => {
      const selectedId = this.lastViewModel?.selectedPlanet?.id;
      if (selectedId) this.onIntent({ type: "resetPlanetParam", id: selectedId, param: "mass" });
    });
    this.valPlanetRadius.addEventListener("dblclick", () => {
      const selected = this.lastViewModel?.selectedPlanet;
      if (selected) {
        this.onIntent({ type: "resetPlanetParam", id: selected.id, param: "repulsionRadiusDp" });
      }
    });
    this.valPlanetElasticity.addEventListener("dblclick", () => {
      const selectedId = this.lastViewModel?.selectedPlanet?.id;
      if (selectedId) this.onIntent({ type: "resetPlanetParam", id: selectedId, param: "elasticity" });
    });

    this.btnDeletePlanet.addEventListener("click", () => {
      const selectedId = this.lastViewModel?.selectedPlanet?.id;
      if (selectedId) this.onIntent({ type: "removeNode", id: selectedId });
    });

    this.codeTabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        this.activePlatform = tab.dataset.platform as PlatformId;
        this.codeTabs.forEach((tEl) => {
          tEl.classList.toggle("active", tEl.dataset.platform === this.activePlatform);
        });
        if (this.lastViewModel) {
          this.renderCode(this.lastViewModel.physics, this.lastViewModel.selectedPlanet, false);
        }
      });
    });

    this.btnCopy.addEventListener("click", async () => {
      if (!this.lastViewModel) return;
      const locale = this.lastViewModel.locale;
      const code = generateSnippet(
        this.activePlatform,
        this.lastViewModel.physics,
        this.lastViewModel.selectedPlanet,
      ).join("\n");
      try {
        await navigator.clipboard.writeText(code);
        this.btnCopy.textContent = t(locale, "copied");
        if (this.copyTimer !== null) window.clearTimeout(this.copyTimer);
        this.copyTimer = window.setTimeout(() => {
          this.copyTimer = null;
          this.btnCopy.textContent = t(this.lastViewModel?.locale ?? locale, "copy");
        }, 1400);
      } catch {
        this.onNotify(code.slice(0, 48));
      }
    });
  }

  render(vm: TunerViewModel, highlightCodeDiff = false): void {
    this.lastViewModel = vm;
    const s = vm.physics;
    const planet = vm.selectedPlanet;

    const contextKey = planet ? `planet:${planet.id}` : "world";
    const contextChanged = contextKey !== this.prevContextKey;
    if (contextChanged) {
      this.prevContextKey = contextKey;
      this.prevRenderedLines.clear();
    }

    this.panel.classList.toggle("open", vm.open);
    this.panel.setAttribute("aria-hidden", String(!vm.open));
    this.btnToggle.setAttribute("aria-expanded", String(vm.open));

    if (this.lastLocale !== vm.locale) {
      this.lastLocale = vm.locale;
      if (this.copyTimer !== null) {
        window.clearTimeout(this.copyTimer);
        this.copyTimer = null;
      }
      this.btnCopy.textContent = t(vm.locale, "copy");
      const closeLabel = t(vm.locale, "close");
      this.btnClose.setAttribute("aria-label", closeLabel);
      this.btnClose.title = closeLabel;
      this.docsLink.href =
        vm.locale === "zh"
          ? "https://github.com/cinpeCan/Deponder/blob/master/README_zh.md#%E5%88%86%E7%AB%AF%E6%8E%A5%E5%85%A5%E6%8C%87%E5%8D%97"
          : "https://github.com/cinpeCan/Deponder#platform-guides";
    }

    const resetTip = t(vm.locale, "dblClickReset");
    this.worldHead.hidden = Boolean(planet);
    this.planetHead.hidden = !planet;
    this.worldControlsEl.hidden = Boolean(planet);
    this.planetControlsEl.hidden = !planet;

    if (planet) {
      this.planetTitleEl.textContent = `Planet · ${planet.displayName}`;
      this.metaEl.textContent =
        vm.locale === "zh"
          ? `${planet.edgeCount} 条连线`
          : formatUnit(planet.edgeCount, "link", "links");
      this.btnReset.disabled = !planet.isDirty;

      const p = planet.physics;
      this.planetPinBtns.forEach((btn) => {
        btn.classList.toggle("active", (btn.dataset.planetPin === "true") === p.pinned);
      });

      this.sliderPlanetMass.value = String(p.mass);
      this.valPlanetMass.textContent = p.mass.toFixed(1);
      this.valPlanetMass.title = resetTip;

      const isInfinite = p.repulsionRadiusDp < 0;
      this.planetRangeBtns.forEach((btn) => {
        btn.classList.toggle("active", (btn.dataset.planetRange === "infinite") === isInfinite);
      });
      this.rowPlanetRadius.classList.toggle("is-disabled", isInfinite);
      this.sliderPlanetRadius.disabled = isInfinite;
      if (isInfinite) {
        this.valPlanetRadius.textContent = t(vm.locale, "infiniteFieldVal");
        this.valPlanetRadius.title = s.preset === "galaxyInfinite" ? "" : resetTip;
      } else {
        const dp = Math.round(p.repulsionRadiusDp);
        this.sliderPlanetRadius.value = String(dp);
        this.valPlanetRadius.textContent = `${dp}dp`;
        this.valPlanetRadius.title = resetTip;
      }

      const normalizedE = normalizeZero(p.elasticity);
      const isNegative = normalizedE < -0.01;
      this.sliderPlanetElasticity.value = String(normalizedE);
      this.valPlanetElasticity.textContent = `${normalizedE > 0 ? "+" : ""}${normalizedE.toFixed(2)}`;
      this.rowPlanetElasticity.classList.toggle("is-negative", isNegative);
      this.valPlanetElasticity.classList.toggle("is-negative", isNegative);
      this.valPlanetElasticity.title = resetTip;

      this.btnDeletePlanet.disabled = !planet.canDelete;
    } else {
      this.metaEl.textContent =
        vm.locale === "zh"
          ? `${vm.nodeCount} 节点 · ${vm.edgeCount} 连线`
          : `${formatUnit(vm.nodeCount, "node", "nodes")} · ${formatUnit(vm.edgeCount, "link", "links")}`;
      this.btnReset.disabled = !vm.isPhysicsDirty;

      this.presetBtns.forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.preset === s.preset);
      });
      const presetHintKey =
        s.preset === "crisp"
          ? "presetHintCrisp"
          : s.preset === "galaxyInfinite"
            ? "presetHintGalaxy"
            : "presetHintBalanced";
      this.presetHintEl.textContent = t(vm.locale, presetHintKey);

      this.sliderDamping.value = String(s.airDamping);
      this.valDamping.textContent = s.airDamping.toFixed(2);

      this.sliderScale.value = String(s.scale);
      this.valScale.textContent = `${s.scale.toFixed(2)}×`;

      this.sliderElasticity.value = String(s.rubberElasticity);
      this.valElasticity.textContent = s.rubberElasticity.toFixed(2);

      this.insetModeBtns.forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.insetMode === s.insetMode);
      });

      if (s.insetMode === "fixed") {
        this.labelGap.textContent = t(vm.locale, "insetFixedRadius");
        this.sliderGap.min = "1";
        this.sliderGap.max = "36";
        this.sliderGap.disabled = false;
        this.valGap.textContent = `${s.insetGapDp}dp`;
        this.rowInsetGap.classList.remove("is-disabled");
      } else if (s.insetMode === "none") {
        this.labelGap.textContent = t(vm.locale, "insetCenterMode");
        this.sliderGap.min = "-12";
        this.sliderGap.max = "24";
        this.sliderGap.disabled = true;
        this.valGap.textContent = t(vm.locale, "centerToCenter");
        this.rowInsetGap.classList.add("is-disabled");
      } else {
        this.labelGap.textContent = t(vm.locale, "insetContourGap");
        this.sliderGap.min = "-12";
        this.sliderGap.max = "24";
        this.sliderGap.disabled = false;
        this.valGap.textContent = `${s.insetGapDp}dp`;
        this.rowInsetGap.classList.remove("is-disabled");
      }
      this.sliderGap.value = String(s.insetGapDp);

      this.valDamping.title = resetTip;
      this.valScale.title = resetTip;
      this.valElasticity.title = resetTip;
      this.valGap.title = s.insetMode === "none" ? "" : resetTip;

      this.swatchBtns.forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.accent === vm.accent);
      });
    }

    this.renderCode(s, planet, highlightCodeDiff && !contextChanged);
  }

  private renderCode(
    settings: PhysicsSettings,
    selectedPlanet: SelectedPlanetViewModel | null,
    highlightDiff: boolean,
  ): void {
    const lines = generateSnippet(this.activePlatform, settings, selectedPlanet);
    const prev = this.prevRenderedLines.get(this.activePlatform);
    const prevSet = prev ? new Set(prev) : null;
    const frag = document.createDocumentFragment();

    for (let i = 0; i < lines.length; i += 1) {
      const span = document.createElement("span");
      const line = lines[i];
      const changed = Boolean(
        highlightDiff && prevSet && line.trim().length > 0 && !prevSet.has(line),
      );
      span.className = changed ? "code-line changed" : "code-line";
      appendHighlightedLine(span, line);
      frag.appendChild(span);
    }

    this.prevRenderedLines.set(this.activePlatform, lines);
    this.codeLinesEl.replaceChildren(frag);
  }
}
