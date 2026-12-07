# Deponder

[![Live Playground](https://img.shields.io/badge/Playground-Live_Demo-38bdf8?style=flat&logo=googlechrome&logoColor=white)](https://cinpecan.github.io/Deponder/)
[![Maven Central](https://img.shields.io/maven-central/v/io.github.cinpecan/deponder.svg?label=Maven%20Central)](https://search.maven.org/search?q=g:%22io.github.cinpecan%22%20AND%20a:%22deponder%22)
[![CI](https://github.com/cinpeCan/Deponder/actions/workflows/ci.yml/badge.svg)](https://github.com/cinpeCan/Deponder/actions/workflows/ci.yml)

<p align="start">
  <a href="README_zh.md"><b>中文说明</b></a>
</p>

Deponder is a non-intrusive force-directed physics interaction library for **Compose Multiplatform**, **Android Views**, **SwiftUI**, and **Pure Web**. Attach point-mass repulsion, spring links, and click-safe dragging directly to standard UI components—updating render transforms with zero wrapper layouts or per-frame relayout.

<p align="center">
  <a href="https://cinpecan.github.io/Deponder/">
    <img src="docs/assets/deponder-demo.gif" width="360" alt="Deponder Demo" />
  </a>
</p>

<p align="center">
  <a href="https://cinpecan.github.io/Deponder/"><b>▶ Try Interactive Playground &amp; Live Physics Tuner</b></a>
</p>

## Architecture & Operators

<p align="center">
  <img src="docs/assets/deponder-architecture.svg" width="880" alt="Deponder Architecture" />
</p>

All hosts share the same five-operator model backed by a single UI-agnostic `deponder-core` kernel:

| Operator | Attach To | Role |
| :--- | :--- | :--- |
| `deponderRoot` | Container (`Box`, `ViewGroup`, `ZStack`, `HTMLElement`) | Simulation coordinate space and frame loop |
| `deponderPlanet` | Node component | Point-mass body with repulsion range and pinning |
| `deponderRubber` | Link component | Hooke spring link with endpoint safe-area trimming |
| `deponderStretch` | Link or inner line child | Stretches a custom link or inner child along the span |
| `deponderDrag` | Node or drag handle | Pointer dragging with `touchSlop` click preservation |

- **Zero wrapper layouts & zero per-frame relayout**: Updates flow exclusively through graphics-layer transforms (`GraphicsLayer` / `RenderNode` / SwiftUI `offset` / CSS individual `translate`), leaving existing animations and hover transforms intact.
- **Click-safe gesture coexistence**: `deponderDrag` defers interception until pointer travel exceeds `touchSlop`, preserving `.clickable {}`, `OnClickListener`, SwiftUI `Button` / `.onTapGesture`, and inner `<button>` / `<a>` clicks.
- **1/120s sub-stepping & idle sleep**: Frame-rate-independent integration across 60Hz–240Hz displays suspends frame callbacks (`isAwake == false`, 0% CPU) once motion settles, waking automatically on state or pointer changes.

## Platform Guides

<details>
<summary><b>Compose Multiplatform &amp; Jetpack Compose</b> — <code>io.github.cinpecan:deponder-compose:0.7.2</code> (Android · iOS · Desktop · Web/Wasm)</summary>

**Installation** (`compose-runtime` + `compose-ui` only; zero `compose-foundation` or Material dependencies):

```kotlin
dependencies {
    implementation("io.github.cinpecan:deponder-compose:0.7.2")
}

// Hybrid Android View + Compose projects can align versions via BOM:
dependencies {
    implementation(platform("io.github.cinpecan:deponder-bom:0.7.2"))
    implementation("io.github.cinpecan:deponder")
    implementation("io.github.cinpecan:deponder-compose")
}
```

**Quick Start** (mount `Modifier.deponderRoot` on an unconstrained container such as `Box`):

```kotlin
val state = rememberDeponderState(
    RootPhysics.fromPreset(DeponderDefaults.Presets.Balanced)
)

// Optional: untangle cycles, trees, or disconnected islands on load or topology change
LaunchedEffect(links) {
    state.unfold()
}

Box(modifier = Modifier.fillMaxSize().deponderRoot(state)) {
    links.forEach { link ->
        key(EdgeKey(link.fromId, link.toId)) {
            DeponderDefaultRubber(
                startId = link.fromId,
                endId = link.toId,
                label = link.relation,
                arrowMode = DeponderArrowMode.END,
                physics = RubberPhysics(),
                insets = DeponderRubberInsets.Default,
            )
        }
    }

    nodes.forEach { node ->
        NodeCard(
            node = node,
            modifier = Modifier
                .align(Alignment.Center)
                .deponderPlanet(
                    id = node.id,
                    physics = PlanetPhysics(repulsionRadiusDp = 80f, pinned = node.isAnchor),
                )
                .deponderDrag()
                .clickable { onNodeClicked(node) },
        )
    }
}
```

**Conventions & Custom Styling**

- **Any static nesting depth**: `deponderPlanet` and `deponderRubber` can sit inside nested wrappers under `deponderRoot`, and `Modifier.deponderDrag()` works on either the planet node or an inner drag handle. Use `EdgeKey(a, b)` inside `key(...)` for symmetric, collision-free undirected links.
- **Built-in link styling**: customize `DeponderDefaultRubber` via `DeponderRubberStyle.of(lineColor, lineThickness, arrowSize, labelColor, labelTextSize, labelBackgroundColor)`.
- **Custom link layouts**: chain `Modifier.deponderRubber(startId, endId, physics, insets)` on a link container and `Modifier.deponderStretch()` on the line child (or root link modifier) so sibling badges/labels stay unscaled.

</details>

<details>
<summary><b>Android Native View</b> — <code>io.github.cinpecan:deponder:0.7.2</code> (Kotlin · XML · Java · <code>minSdk 23</code>)</summary>

**Installation** (`lifecycle-common` only; stores bindings in private keyed tag IDs without overwriting `View.getTag()`, reordering children, or modifying `clipChildren`):

```kotlin
dependencies {
    implementation("io.github.cinpecan:deponder:0.7.2")
}
```

**Quick Start (Kotlin)** (planet and rubber views must be **direct children** of the `deponderRoot` `ViewGroup`):

```kotlin
val controller = rootFrameLayout.deponderRoot(
    lifecycleOwner = this,
    physics = RootPhysics.fromPreset(DeponderDefaults.Presets.Balanced),
)

val rubberView = DeponderRubberView(this)
    .withLabel("depends on")
    .withArrowMode(DeponderArrowMode.END)
rootFrameLayout.addView(rubberView)
rubberView.deponderRubber("core", "ui")

cardCore.deponderPlanet("core", PlanetPhysics(pinned = true))
cardUi.deponderPlanet("ui")
cardUi.deponderDrag()
cardUi.setOnClickListener { showDetail("ui") }

controller.unfold() // safe before initial layout completes

// Unbind dynamically removed views when needed:
// cardUi.clearDeponderPlanet(); rubberView.clearDeponderRubber()
```

**XML Layout & Attributes** (`DeponderRubberView` binds automatically on attach when both endpoints are set):

```xml
<com.cinpe.deponder.DeponderRubberView
    android:layout_width="wrap_content"
    android:layout_height="wrap_content"
    app:deponderStartId="core"
    app:deponderEndId="ui"
    app:deponderLabel="depends on"
    app:deponderArrowMode="end"
    app:deponderNaturalLength="wrap_content"
    app:deponderInsets="both" />
```

- **Topology & physics**: `app:deponderStartId`, `app:deponderEndId`, `app:deponderElasticity`, `app:deponderNaturalLength` (`wrap_content` or dimension), `app:deponderInsets` (`both`, `none`, `start`, `end`, or dimension), `app:deponderInsetGap`
- **Visual styling**: `app:deponderLabel`, `app:deponderArrowMode` (`none`, `end`, `start`, `both`), `app:deponderLineColor`, `app:deponderLineThickness`, `app:deponderArrowSize`, `app:deponderLabelColor`, `app:deponderLabelTextSize`, `app:deponderLabelBackgroundColor`

**Java Interop, Custom Links & Controller Extras**

- **Java callers**: use static helpers on `DeponderViews` (`deponderRoot`, `deponderPlanet`, `deponderRubber`, `deponderStretch`, `deponderDrag`, `clearDeponderPlanet`, `clearDeponderRubber`) and fluent `with*` builders on `DeponderRubberView` (`withLabel`, `withArrowMode`, `withInsets`, `withPhysics`, `withLineStyle`, `withLabelStyle`).
- **Custom link views**: call `linkContainer.deponderRubber(startId, endId, physics, insets)` and mark the stretching line child with `lineView.deponderStretch()` or XML `android:tag="@string/deponder_stretch"`.
- **Android controller extras**: alongside the shared runtime control surface, `DeponderController` exposes `cancel()`, `isCancelled`, and `rootView` (and `deponderDrag()` preserves `OnClickListener`, `OnLongClickListener`, and ripples).

</details>

<details>
<summary><b>SwiftUI</b> — SwiftPM <code>Deponder</code> / <code>DeponderCore</code> (Native iOS 18+ · macOS 15+ · Zero Gradle)</summary>

**Installation (Swift Package Manager)** — powered by official Kotlin Swift Export (**zero Kotlin/Gradle toolchain or Objective-C bridging required**). Add `https://github.com/cinpeCan/Deponder.git` (`0.7.2`+) in Xcode (**File → Add Package Dependencies…**) or `Package.swift`:

| Product | Target | Platforms |
| :--- | :--- | :--- |
| `Deponder` | Native SwiftUI operators + `DeponderDefaultRubber` (re-exports `DeponderCore`) | iOS 18+, macOS 15+ (`arm64`) |
| `DeponderCore` | Headless Swift Export physics kernel (`SimulationWorld`, configs, presets) | iOS 18+, macOS 15+ (`arm64`) |

```swift
dependencies: [
    .package(url: "https://github.com/cinpeCan/Deponder.git", from: "0.7.2")
]
```

**Quick Start** (mount `.deponderRoot(state)` on an unconstrained container such as `ZStack`):

```swift
import Deponder
import SwiftUI

struct KnowledgeGraphView: View {
    @State private var state = DeponderState(physics: .balanced)

    var body: some View {
        ZStack {
            ForEach(links) { link in
                DeponderDefaultRubber(
                    startId: link.fromId,
                    endId: link.toId,
                    label: link.relation,
                    arrowMode: .end,
                    physics: .default,
                    insets: .default
                )
            }

            ForEach(nodes) { node in
                NodeCard(node: node)
                    .deponderPlanet(
                        id: node.id,
                        physics: .make(repulsionRadiusDp: 80, pinned: node.isAnchor)
                    )
                    .deponderDrag()
                    .onTapGesture { select(node) }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .deponderRoot(state)
        .onAppear { state.unfold() }
    }
}
```

**Conventions & Custom Styling**

- **Hierarchy & drag**: `.deponderPlanet` and `.deponderRubber` / `DeponderDefaultRubber` work at any static nesting depth; `.deponderDrag()` works both outside `.deponderPlanet(...)` and on inner drag-handle child views. Driven by `CADisplayLink` / `CVDisplayLink`.
- **Styling & custom links**: customize `DeponderDefaultRubber` via `DeponderRubberStyle(lineColor:lineThickness:arrowSize:labelColor:labelTextSize:labelBackgroundColor:)`, or attach `.deponderRubber(startId:endId:physics:insets:)` on a container + `.deponderStretch()` on its line child.

</details>

<details>
<summary><b>Pure Web</b> — <code>@cinpecan/deponder-dom</code> / <code>deponder-react</code> / <code>deponder-core</code> (HTML · DOM · React · Zero Kotlin)</summary>

Synchronous ESM + `.d.ts` bindings compiled via Kotlin/JS (IR) with `kotlinx-coroutines-core` 100% eliminated by DCE — **no `.wasm` loading, no `await init()`, and no `COOP/COEP` headers**:

| Package | Role | Minified (Gzip) |
| :--- | :--- | ---: |
| `@cinpecan/deponder-core` | Synchronous KMP JS(IR) physics kernel, presets, `DeponderWorld`, `Float32Array` snapshots | **36.3 KB** (Brotli 31.4 KB) |
| `@cinpecan/deponder-dom` | Zero-dep DOM 5-operator engine, Pointer Events drag, `createDefaultRubber`, Web Components | **45.6 KB** (Brotli 39.8 KB) |
| `@cinpecan/deponder-react` | Thin React hooks & `<DeponderRoot>` / `<DeponderDefaultRubber>` (0 re-renders/frame) | Peer: `react >= 18` |

To build the JS(IR) bridge and packages locally in this repo (or try zero-install in the [Live Playground](https://cinpecan.github.io/Deponder/)): `./gradlew :deponder-web-core:assembleDeponderWebCorePackage && npm --prefix web install && npm --prefix web run build`

**Quick Start (React — zero per-frame re-renders)**

```tsx
import { useEffect, useRef } from "react";
import {
  DeponderDefaultRubber, DeponderRoot, type DeponderRootController,
  useDeponderDrag, useDeponderPlanet, useMergedRefs,
} from "@cinpecan/deponder-react";

function PlanetCard({ id, pinned = false, label }: { id: string; pinned?: boolean; label: string }) {
  const ref = useMergedRefs(useDeponderPlanet<HTMLDivElement>(id, { pinned }), useDeponderDrag<HTMLDivElement>());
  return <div ref={ref} className="absolute left-1/2 top-1/2 hover:scale-105 transition-transform">{label}</div>;
}

export function KnowledgeGraph() {
  const ctrlRef = useRef<DeponderRootController | null>(null);
  useEffect(() => { ctrlRef.current?.unfold(); }, []);

  return (
    <DeponderRoot controllerRef={ctrlRef} physics="balanced" style={{ width: "100%", height: 520 }}>
      <DeponderDefaultRubber startId="core" endId="ui" label="drives" arrowMode="end" />
      <PlanetCard id="core" pinned label="Core" />
      <PlanetCard id="ui" label="UI" />
    </DeponderRoot>
  );
}
```

**Quick Start (Zero-Build HTML Web Components & Vanilla DOM)**

```html
<style>[data-deponder-planet] { position: absolute; left: 50%; top: 50%; padding: 8px 14px; border-radius: 10px; }</style>
<script type="importmap">
{ "imports": { "@cinpecan/deponder-core": "./node_modules/@cinpecan/deponder-core/dist/index.js", "@cinpecan/deponder-dom": "./node_modules/@cinpecan/deponder-dom/dist/index.js" } }
</script>

<deponder-root id="graph" preset="balanced" style="height: 520px;">
  <deponder-rubber from="core" to="dom" label="drives" arrow="end"></deponder-rubber>
  <div data-deponder-planet="core" data-deponder-pinned data-deponder-drag>Core</div>
  <div data-deponder-planet="dom" data-deponder-drag>DOM</div>
</deponder-root>

<script type="module">
  import { registerDeponderElements } from "@cinpecan/deponder-dom";
  registerDeponderElements();
  requestAnimationFrame(() => document.getElementById("graph").unfold());
</script>
```

Imperative Vanilla DOM uses the same 5 operators on `deponderRoot(containerEl, { physics: DeponderPresets.balanced })`: `root.defaultRubber(...)`, `root.planet(...)`, `root.drag(...)`, `root.rubber(...)`, `root.stretch(...)`, `root.unfold()`, `root.destroy()`.

**Declarative Attributes, Styling & Web Guarantees**

- **HTML attributes**: `<deponder-root>` (`preset`, `scale`); `<deponder-rubber>` (`from`, `to`, `label`, `arrow`, `insets`, `natural-length`, `elasticity`, `line-color`, `label-color`); nodes (`data-deponder-planet`, `data-deponder-pinned`, `data-deponder-mass`, `data-deponder-repulsion`, `data-deponder-elasticity`); drag (`data-deponder-drag`, `data-deponder-touch-slop`); custom links (`data-deponder-rubber="a:b"` or `data-deponder-start`/`data-deponder-end`, `data-deponder-insets`, `data-deponder-natural-length`, `data-deponder-stretch`).
- **Styling & custom links**: pass `style={{ lineColor, lineThickness, arrowSize, labelColor, labelTextSize, labelBackgroundColor }}` to `defaultRubber` / `<DeponderDefaultRubber />`, or pair `root.rubber` / `useDeponderRubber` with `root.stretch` / `useDeponderStretch`.
- **Web engineering guarantees**: updates CSS individual `style.translate` / `scale` / `rotate` (`px == dp`, `density = 1.0`) without overwriting `el.style.transform`; sets `isolation: isolate` on root so `z-index: -1` links sit cleanly above solid backgrounds; defers `setPointerCapture` past `touchSlop` so nested `<button>`/`<a>` clicks never drop; exposes `setScale(scale)`, `syncLayout()`, `stepFrame(dtSeconds)`, and `destroy()` on `DeponderRootController`.

</details>

## Physics, Insets & Runtime Control

All hosts share the deterministic `deponder-core` presets (`DeponderDefaults.Presets`, or `DeponderPresets` on Web) and runtime control surface:

| Preset | Damping | Wall / Node Range | Spring | Characteristics |
| :--- | :--- | :--- | :--- | :--- |
| `Balanced` | `1.45f` | `110dp` / `80dp` | `1.68f` | General-purpose damping with one mild rebound |
| `Crisp` | `2.6f` | `110dp` / `80dp` | `2.4f` | Higher damping and stiffer springs for fast settling |
| `GalaxyInfinite` | `1.6f` | `INFINITE_RANGE` | `1.5f` | Full-viewport centering and `1/r²` repulsion |

- **Unified runtime control** (`DeponderState` in Compose/SwiftUI, `DeponderController` in Android View, `DeponderRootController` on Web):
  - **Topology & physics**: `unfold()` (one-shot untangling across cycles/trees/islands; auto-defers if called pre-layout), `updatePhysics(...)`, `submitScale(scale)` (Web: `setScale(scale)`), `submitRubberElasticity(elasticity)`, `setPinned(id, pinned)`
  - **Imperative nodes & state**: `moveTo(id, x, y)`, `dragBy(id, dx, dy)`, `setPressed(id, pressed)`, `bringToFront(id)`, plus observed/readonly `scale`, `isAwake`, `physics`

<details>
<summary><b>Physics Configuration (<code>RootPhysics</code>, <code>PlanetPhysics</code>, <code>RubberPhysics</code>)</b></summary>

Apply a preset consistently across Kotlin hosts:

```kotlin
val preset = DeponderDefaults.Presets.Balanced
val rootPhysics = RootPhysics.fromPreset(preset)
val planetPhysics = PlanetPhysics.fromPreset(preset, pinned = false)
val rubberPhysics = RubberPhysics.fromPreset(preset)
```

- **`RootPhysics`**:
  - `airDamping` (`1/s`): Newtonian viscous drag controlling velocity decay (`0f` for perpetual motion).
  - `initScale`, `minScale`, `maxScale`: Zoom multiplier bounds (`1.0f`, `0.5f`, `1.5f` by default).
  - `wallRepulsionDp`: Distance in `dp` from edges where inward wall forces act (`INFINITE_RANGE = -1f` for full-viewport centering); customize per-edge stiffness with `wallElasticityStart/Top/End/Bottom`.
  - Builders: `withAirDamping(...)`, `withScaleBounds(initScale, minScale, maxScale)`, `withWallRepulsionDp(...)`.
- **`PlanetPhysics`**:
  - `mass` (`2.293f`): Point-mass inertia.
  - `repulsionRadiusDp` (`80f`): Explicit interaction radius in `dp` (honored directly without degree scaling), or `INFINITE_RANGE` (`-1f`) for unbounded `1/r²` repulsion.
  - `elasticity` (`1.33f`): Positive values repel neighbors; negative values attract.
  - `pinned` (`false`): Fixes a planet at its current position while still exerting forces on neighbors.
  - Builders: `withMass(...)`, `withRepulsionRadiusDp(...)`, `withElasticity(...)`, `withPinned(...)`.
- **`RubberPhysics`**:
  - **Content-adaptive (default)**: `RubberPhysics()` (`AUTO_LENGTH`) expands rest length from measured label width plus padding: `RubberPhysics.auto(contentPaddingDp = 80f, minLengthDp = 110f, maxLengthDp = DeponderDefaults.INFINITE_RANGE, elasticity = 1.68f)`.
  - **Fixed length**: `RubberPhysics.fixed(naturalLengthDp = 120f, elasticity = 1.68f)` or `RubberPhysics(elasticity = 1.68f, naturalLengthDp = 120f)`.
  - Builders: `withElasticity(...)`, `withNaturalLengthDp(...)`, `withAutoLength(...)`.

</details>

<details>
<summary><b>Link Geometry, Wide Cards &amp; <code>DeponderRubberInsets</code> Modes</b></summary>

Deponder separates physical equilibrium in `deponder-core` from endpoint visual trimming in the UI layer:

- **`RubberPhysics` sets center-to-center rest length**: Planets are point masses whose dimensions are independent of spring forces. Both `naturalLengthDp` and `RubberPhysics.auto(...)` constrain the distance between node **centers**.
- **`DeponderRubberInsets` trims only the visual span**: Visual endpoint insets are subtracted along the link axis without changing spring forces or triggering relayout (`visibleSpanPx = max(0f, centerDistancePx - startInsetPx - endInsetPx)`).
- **Sizing links between wide cards**: For wide pills or cards, size rest length and repulsion radius above combined half-widths (`naturalLengthDp >= halfWidth(start) + halfWidth(end) + desiredGapDp`) so springs neither pull cards into overlap nor collapse `visibleSpanPx` to `0px`.

| Preset / Factory | Start → End | Behavior |
| :--- | :--- | :--- |
| `Default` / `contour(gapDp)` | `CONTOUR` → `CONTOUR` | Trims at rounded-box contours plus `gapDp` (`4dp` default; also `contour(startDp, endDp)`) |
| `None` / `none()` | `NONE` → `NONE` | Connects center-to-center; omits built-in arrowheads on `NONE` endpoints |
| `fixed(insetDp)` | `FIXED` → `FIXED` | Trims by explicit `dp` distances from each planet center (also `fixed(startDp, endDp)`) |
| `startOnly(gapDp)` | `CONTOUR` → `NONE` | Trims at `startId` contour and anchors to `endId` center |
| `endOnly(gapDp)` | `NONE` → `CONTOUR` | Anchors to `startId` center and stops arrowheads at `endId` contour |

Mix sides independently with `withStartNone()`, `withEndNone()`, `withStartContour(gapDp)`, `withEndContour(gapDp)`, `withStartFixed(insetDp)`, and `withEndFixed(insetDp)`.

</details>

<details>
<summary><b>Headless Core — <code>io.github.cinpecan:deponder-core:0.7.2</code> (KMP) &amp; <code>@cinpecan/deponder-core</code> (Web / Node)</b></summary>

**Kotlin Multiplatform (`SimulationWorld`)** — supports **Android**, **iOS**, **macOS (`macosArm64`)**, **Desktop (JVM 17)**, **Web (`wasmJs`)**, and **JS (`browser` / `nodejs`)**:

```kotlin
// build.gradle.kts: implementation("io.github.cinpecan:deponder-core:0.7.2")
val world = SimulationWorld(RootPhysics().toEnvironmentSpec(density))
world.updateViewport(widthPx, heightPx)

world.syncTopology(
    planets = listOf(PlanetPhysics().toPlanetSpec("a", density), PlanetPhysics().toPlanetSpec("b", density)),
    edges = listOf(RubberPhysics().toRubberSpec("a", "b", density)),
    initialPositionProvider = { Vec2(widthPx * 0.5f, heightPx * 0.5f) },
)
// Or register incrementally via upsertPlanet / upsertRubber and removePlanet / removeRubber

world.unfold()
val keepStepping = world.step(dtSeconds, scale)
val body = world.bodies.first()           // x, y, vx, vy, dx, dy
val pose = world.rubbers.first()          // centerX, centerY, rotationDeg
val visiblePx = pose.resolvedLength(DeponderRubberInsets.Default, density)
```

**Web / TypeScript (`DeponderWorld` + Zero-GC `Float32Array`)** — for `<canvas>`, WebGL, or Node.js simulations:

```ts
import {
  DeponderPresets, DeponderWorld, PLANET_SNAPSHOT_STRIDE, RUBBER_SNAPSHOT_STRIDE,
} from "@cinpecan/deponder-core";

const world = new DeponderWorld(DeponderPresets.balanced, 1.0);
world.updateViewport(800, 600);
world.upsertPlanet("a", 380, 300, { pinned: true });
world.upsertPlanet("b", 420, 300);
world.upsertRubber("a", "b");
world.unfold();

const planetBuf = new Float32Array(world.planetCount * PLANET_SNAPSHOT_STRIDE); // stride = 7
const rubberBuf = new Float32Array(RUBBER_SNAPSHOT_STRIDE);                      // stride = 13

while (world.stepSync(1 / 60)) {
  const count = world.writePlanetTransforms(planetBuf);
  world.writeRubberPose("a", "b", rubberBuf, 0);
}
```

</details>

## License

Licensed under the Apache License, Version 2.0. See [LICENSE](LICENSE).

```text
Copyright (c) 2022-present, Cinpecan and Deponder Contributors.
Licensed under the Apache License, Version 2.0: https://www.apache.org/licenses/LICENSE-2.0
```
