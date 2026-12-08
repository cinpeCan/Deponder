# Deponder

[![Live Playground](https://img.shields.io/badge/Playground-Live_Demo-38bdf8?style=flat)](https://cinpecan.github.io/Deponder/)
[![Maven Central](https://img.shields.io/maven-central/v/io.github.cinpecan/deponder?style=flat&label=Maven%20Central)](https://central.sonatype.com/artifact/io.github.cinpecan/deponder)
[![npm](https://img.shields.io/npm/v/@cinpecan/deponder-dom?style=flat&label=npm)](https://www.npmjs.com/search?q=%40cinpecan%2Fdeponder)
[![SwiftPM](https://img.shields.io/badge/SwiftPM-iOS_18%2B_%7C_macOS_15%2B-F05138?style=flat)](Package.swift)
[![CI](https://img.shields.io/github/actions/workflow/status/cinpeCan/Deponder/ci.yml?style=flat&label=CI)](https://github.com/cinpeCan/Deponder/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/License-Apache--2.0-blue?style=flat)](LICENSE)

**[English](README.md)**

Deponder 是面向 **Compose Multiplatform**、**Android View**、**SwiftUI** 与 **纯网页端** 的非侵入式力导向物理交互库。直接为标准 UI 组件附加质点排斥、弹簧牵引与点击安全的物理拖拽 — 仅更新渲染变换层，零包裹容器、零每帧重排。

<p align="center">
  <a href="https://cinpecan.github.io/Deponder/">
    <img src="docs/assets/deponder-demo.gif" width="360" alt="Deponder 演示效果" />
  </a>
</p>

<p align="center">
  <a href="https://cinpecan.github.io/Deponder/"><b>▶ 在线体验交互 Playground &amp; 实时物理调参器（Web / 桌面端）</b></a>
</p>

## 为什么选择 Deponder 与平台支持矩阵

- **聚焦交互式图谱与看板**：适用于关系图谱、知识图谱、标签星云、依赖与架构拓扑图，以及带物理反馈的交互式卡片看板。
- **真正的原生 UI 组件（非 Canvas/SVG）**：与 D3-force、Cytoscape 或 React Flow 等重型画布不同，节点保持为标准的 Compose、Android View、SwiftUI 或 HTML/React 组件 — 原生保留无障碍支持、按钮与输入框、水波纹、深色模式以及原生/CSS 动画。
- **有界自组织物理舞台**：Deponder 专注于有界容器内的力导向物理排布（通过 `submitScale` / `setScale` 调节物理尺度），而非接管无限画布相机；需要无限画布时，可直接嵌套在外部平移/缩放容器内组合使用。
- **混合四叉树扩展能力**：`deponder-core` 在节点达到 64+ 时自动切换至 Barnes-Hut 四叉树近似、256+ 时启用并行分块计算，且运动静止后自动进入 0% CPU 休眠。

| 平台 | 产物 / 包名 | 支持目标与环境要求 | UI 运行时 |
| :--- | :--- | :--- | :--- |
| **Compose Multiplatform** | `io.github.cinpecan:deponder-compose:0.7.2` | Android（`minSdk 23`，JVM 17）· iOS（`arm64` / `simArm64`）· Desktop JVM 17（Win/Mac/Linux）· Web（`wasmJs` 浏览器） | `compose-runtime` + `compose-ui` |
| **Android View** | `io.github.cinpecan:deponder:0.7.2` | Android（`minSdk 23`，Kotlin · XML · Java） | `deponder-core` + `lifecycle-common`（零 `appcompat`/Material） |
| **SwiftUI** | SwiftPM `Deponder` / `DeponderCore`（`0.7.2`） | iOS 18+ · macOS 15+（`arm64`），Swift 6 / Xcode 16+ | 原生 SwiftUI + Swift Export（零 Gradle） |
| **纯网页端** | `@cinpecan/deponder-{react,dom,core}`（`0.7.2`） | 浏览器 · Electron · Tauri · Node.js（React 包需 `react >= 18`） | 同步 ESM + `.d.ts`（零 WASM / `COOP/COEP`） |
| **无 UI 物理内核** | `io.github.cinpecan:deponder-core:0.7.2` / `@cinpecan/deponder-core` | Android · iOS · macOS（`arm64`）· JVM 17 · `wasmJs` · JS（`browser` / `nodejs`） | 无 UI 依赖的 `SimulationWorld` / `DeponderWorld` |

## 架构与五大算子

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/deponder-architecture-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/deponder-architecture.svg" />
    <img src="docs/assets/deponder-architecture.svg" width="880" alt="Deponder 架构示意图" />
  </picture>
</p>

所有宿主端均基于同一套无 UI 依赖的 `deponder-core` 物理内核，共享一致的五大算子模型：

| 算子 | 挂载目标 | 作用 |
| :--- | :--- | :--- |
| `deponderRoot` | 根容器（`Box` / `ViewGroup` / `ZStack` / `HTMLElement`） | 建立仿真坐标系并驱动帧循环 |
| `deponderPlanet` | 节点组件 | 注册具备质量、斥力半径与固定状态的质点 |
| `deponderRubber` | 连线组件 | 连接两端节点 ID 的胡克弹簧连线，支持端点安全区（Insets）裁剪 |
| `deponderStretch` | 连线或内部线条子元素 | 使自定义连线或内部线条随间距拉伸 |
| `deponderDrag` | 节点本体或拖拽手柄 | 启用物理拖拽，并通过 `touchSlop` 保留点击事件 |

- **零包裹容器、零每帧重排**：位移与缩放完全在渲染变换层（`GraphicsLayer` / `RenderNode` / SwiftUI `offset` / CSS 独立 `translate`）更新，不破坏原有动画与悬停变换。
- **手势与点击共存**：`deponderDrag` 在位移超过 `touchSlop` 后才接管指针，完整保留 `.clickable {}`、`OnClickListener`、SwiftUI `Button` / `.onTapGesture` 与卡片内部 `<button>` / `<a>` 点击。
- **1/120s 子步积分与静止休眠**：在 60Hz–240Hz 屏幕上保持一致手感；节点静止后自动挂起帧循环（`isAwake == false`，0% CPU），状态变更或指针交互时即时唤醒。

## 分端接入指南

<details open>
<summary><b>Compose Multiplatform 与 Jetpack Compose</b> — <code>io.github.cinpecan:deponder-compose:0.7.2</code>（Android · iOS · Desktop · Web/Wasm）</summary>

**依赖引入**（Compose 侧仅依赖 `compose-runtime` 与 `compose-ui`，不引入 `compose-foundation` 或 Material；Android/Desktop 需 JVM 17）：

```kotlin
// KMP 共享模块（Android、iOS arm64/simArm64、Desktop Win/Mac/Linux、wasmJs 浏览器）
kotlin {
    sourceSets {
        commonMain.dependencies {
            implementation("io.github.cinpecan:deponder-compose:0.7.2")
        }
    }
}

// 单端 Android/Desktop 或 Android View + Compose 混合工程可通过 BOM 对齐版本：
dependencies {
    implementation(platform("io.github.cinpecan:deponder-bom:0.7.2"))
    implementation("io.github.cinpecan:deponder")         // 可选：Android View
    implementation("io.github.cinpecan:deponder-compose")
}
```

> 支持目标：`android`（`minSdk 23`，JVM 17）、`desktop` JVM 17（Windows / macOS / Linux）、`iosArm64`、`iosSimulatorArm64`（不含 `iosX64`）与 `wasmJs`（`browser`）。

**快速上手**（将 `Modifier.deponderRoot` 挂载在 `Box` 等无强排布约束的容器上）：

```kotlin
val state = rememberDeponderState(
    RootPhysics.fromPreset(DeponderDefaults.Presets.Balanced)
)

// 可选：在首次加载或拓扑变更时触发一次理顺展开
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

**层级约定与自定义样式**

- **任意静态嵌套深度**：`deponderPlanet` 与 `deponderRubber` 可放置于 `deponderRoot` 内任意嵌套层级，`Modifier.deponderDrag()` 支持加在节点本体或内部拖拽手柄；无向连线建议使用对称无冲突的 `EdgeKey(a, b)` 作为 `key(...)`。
- **内置连线样式**：通过 `DeponderRubberStyle.of(lineColor, lineThickness, arrowSize, labelColor, labelTextSize, labelBackgroundColor)` 定制 `DeponderDefaultRubber`。
- **自定义连线组件**：在连线容器挂载 `Modifier.deponderRubber(startId, endId, physics, insets)`，在线条子组件（或容器自身）追加 `Modifier.deponderStretch()`，即可仅拉伸线条而保持标签比例不变。

</details>

<details>
<summary><b>Android View</b> — <code>io.github.cinpecan:deponder:0.7.2</code>（Kotlin · XML · Java · <code>minSdk 23</code>）</summary>

**依赖引入**（对外 `api` 仅暴露 `deponder-core` 与 `lifecycle-common` — 零 `appcompat` 与 Material 传递依赖；运行时使用 `lifecycle-runtime-ktx` 与协程；绑定状态存放在私有资源 tag ID 中，不覆盖 `View.getTag()`，也不改动子视图顺序或宿主 `clipChildren`）：

```kotlin
dependencies {
    implementation("io.github.cinpecan:deponder:0.7.2")
}
```

**快速上手（Kotlin）**（推荐使用无强排布约束的 `FrameLayout`，并为节点子 View 设置 `android:layout_gravity="center"` 以免初始堆叠在 `(0, 0)`；`deponderPlanet` 与 `deponderRubber` 必须是 `deponderRoot` `ViewGroup` 的**直接子 View**）：

```kotlin
// 在 Fragment 中请传入 `lifecycleOwner = viewLifecycleOwner`（不要传 `this`）。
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

controller.unfold() // 支持在首次布局完成前调用

// 动态移除组件时可显式解绑：
// cardUi.clearDeponderPlanet(); rubberView.clearDeponderRubber()
```

**XML 声明与属性列表**（同时指定起止节点 ID 时会在附加到窗口时自动绑定）：

```xml
<FrameLayout
    android:id="@+id/rootFrameLayout"
    android:layout_width="match_parent"
    android:layout_height="match_parent">

    <com.cinpe.deponder.DeponderRubberView
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        app:deponderStartId="core"
        app:deponderEndId="ui"
        app:deponderLabel="depends on"
        app:deponderArrowMode="end"
        app:deponderNaturalLength="wrap_content"
        app:deponderInsets="both" />

    <!-- 在此放置节点子 View，并建议设置 android:layout_gravity="center" -->
</FrameLayout>
```

- **拓扑与物理**：`app:deponderStartId`、`app:deponderEndId`、`app:deponderElasticity`、`app:deponderNaturalLength`（`wrap_content` 或具体尺寸）、`app:deponderInsets`（`both` / `none` / `start` / `end` 或具体尺寸）、`app:deponderInsetGap`
- **视觉样式**：`app:deponderLabel`、`app:deponderArrowMode`（`none` / `end` / `start` / `both`）、`app:deponderLineColor`、`app:deponderLineThickness`、`app:deponderArrowSize`、`app:deponderLabelColor`、`app:deponderLabelTextSize`、`app:deponderLabelBackgroundColor`

**Java 调用、自定义连线 View 与扩展控制**

- **Java 调用方**：使用 `DeponderViews` 静态方法（`deponderRoot`、`deponderPlanet`、`deponderRubber`、`deponderStretch`、`deponderDrag`、`clearDeponderPlanet`、`clearDeponderRubber`）与 `DeponderRubberView` 的流式 `with*` 方法（`withLabel`、`withArrowMode`、`withInsets`、`withPhysics`、`withLineStyle`、`withLabelStyle`）。
- **自定义连线 View**：调用 `linkContainer.deponderRubber(startId, endId, physics, insets)`，并在线条子 View 上调用 `lineView.deponderStretch()` 或于 XML 设置 `android:tag="@string/deponder_stretch"`。
- **Android 控制器扩展**：除共享运行时控制接口外，`DeponderController` 额外提供 `cancel()`、`isCancelled` 与 `rootView`（且 `deponderDrag()` 保持 `OnClickListener`、`OnLongClickListener` 与水波纹正常）。

</details>

<details>
<summary><b>SwiftUI</b> — SwiftPM <code>Deponder</code> / <code>DeponderCore</code>（原生 iOS 18+ · macOS 15+ · 零 Gradle）</summary>

**依赖引入（Swift Package Manager）** — 基于官方 Kotlin Swift Export（**无需任何 Kotlin / Gradle 工具链或 Objective-C 桥接**）。需要 **Swift 6 / Xcode 16+** 与 Apple Silicon（仅 `arm64`，不含 Intel macOS）。在 Xcode（**File → Add Package Dependencies…**）或 `Package.swift` 中引入 `https://github.com/cinpeCan/Deponder.git`（`0.7.2`+）：

| Product | 定位 | 支持平台 |
| :--- | :--- | :--- |
| `Deponder` | 原生 SwiftUI 五大算子与 `DeponderDefaultRubber`（自动导出 `DeponderCore`） | iOS 18+、macOS 15+（`arm64`） |
| `DeponderCore` | 官方 Kotlin Swift Export 导出的无 UI 物理内核（`SimulationWorld`、配置与预设） | iOS 18+、macOS 15+（`arm64`） |

```swift
dependencies: [
    .package(url: "https://github.com/cinpeCan/Deponder.git", from: "0.7.2"),
],
targets: [
    .target(
        name: "YourApp",
        dependencies: [
            .product(name: "Deponder", package: "Deponder"),
        ]
    ),
]
```

**快速上手**（将 `.deponderRoot(state)` 挂载在 `ZStack` 等无强排布约束的容器上）：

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

**层级约定与自定义样式**

- **层级与手势**：`.deponderPlanet` 与 `.deponderRubber` / `DeponderDefaultRubber` 可位于任意静态嵌套深度；`.deponderDrag()` 同时支持挂在 `.deponderPlanet(...)` 外侧或内部拖拽手柄子视图上，底层在 iOS 与 macOS 15+ 上均由 `CADisplayLink` 驱动（并配有 `ContinuousClock` 回退）。
- **样式与自定义连线**：通过 `DeponderRubberStyle(lineColor:lineThickness:arrowSize:labelColor:labelTextSize:labelBackgroundColor:)` 定制 `DeponderDefaultRubber` 样式，或在容器挂 `.deponderRubber(startId:endId:physics:insets:)` 并为内部线条挂 `.deponderStretch()`。

</details>

<details>
<summary><b>纯网页端</b> — <code>@cinpecan/deponder-dom</code> / <code>deponder-react</code> / <code>deponder-core</code>（浏览器 · Electron · Tauri · React · 零 Kotlin）</summary>

基于 Kotlin/JS (IR) 编译（已通过 DCE **100% 剔除 `kotlinx-coroutines-core`**）的标准同步 ESM + `.d.ts` 包 — **无需加载 `.wasm`、无需 `await init()`、无需配置 `COOP/COEP` 响应头**，开箱兼容浏览器、**Electron** 与 **Tauri** WebView：

| 包名 | 定位 | 体积 / 依赖 |
| :--- | :--- | ---: |
| `@cinpecan/deponder-core` | 纯同步 KMP JS(IR) 物理内核、预设、`DeponderWorld` 与 `Float32Array` 快照 | **36.3 KB** gzip（Brotli 31.4 KB） |
| `@cinpecan/deponder-dom` | 零框架依赖 DOM 五大算子、Pointer Events 拖拽、`createDefaultRubber` 与 Web Components | **46.4 KB** gzip（Brotli 40.5 KB） |
| `@cinpecan/deponder-react` | 薄 React Hooks 与 `<DeponderRoot>` / `<DeponderDefaultRubber>`（每帧 0 re-render） | Peer: `react >= 18` |

**依赖引入**（或先在[在线 Playground](https://cinpecan.github.io/Deponder/) 零安装体验）：

```bash
npm install @cinpecan/deponder-react   # React（自动包含 dom 与 core）
# 或按需安装：
npm install @cinpecan/deponder-dom     # 原生 DOM / Web Components（自动包含 core）
npm install @cinpecan/deponder-core    # 仅物理内核（Canvas / WebGL / Node）
```

**快速上手（React — 每帧重渲染次数为 0）**

```tsx
import { useCallback, useRef } from "react";
import {
  DeponderDefaultRubber,
  DeponderRoot,
  type DeponderRootController,
  useDeponderDrag,
  useDeponderPlanet,
  useMergedRefs,
} from "@cinpecan/deponder-react";

function PlanetCard({ id, pinned = false, label }: { id: string; pinned?: boolean; label: string }) {
  const ref = useMergedRefs(
    useDeponderPlanet<HTMLDivElement>(id, { pinned }),
    useDeponderDrag<HTMLDivElement>(),
  );
  // 原有 CSS 或 Tailwind 悬停变换（如 hover:scale-105）均不受影响。
  return (
    <div ref={ref} style={{ position: "absolute", left: "50%", top: "50%" }}>
      {label}
    </div>
  );
}

export function KnowledgeGraph() {
  const ctrlRef = useRef<DeponderRootController | null>(null);
  const handleController = useCallback((ctrl: DeponderRootController | null) => {
    ctrlRef.current = ctrl;
    ctrl?.unfold();
  }, []);

  return (
    <DeponderRoot controllerRef={handleController} physics="balanced" style={{ width: "100%", height: 520 }}>
      <DeponderDefaultRubber startId="core" endId="ui" label="drives" arrowMode="end" />
      <PlanetCard id="core" pinned label="Core" />
      <PlanetCard id="ui" label="UI" />
    </DeponderRoot>
  );
}
```

**快速上手（命令式 Vanilla DOM）**

```ts
import { DeponderPresets, deponderRoot } from "@cinpecan/deponder-dom";

// 请确保 containerEl 设置了 `position: relative` 与明确高度（例如 520px）。
const root = deponderRoot(containerEl, { physics: DeponderPresets.balanced });
root.defaultRubber({ startId: "core", endId: "dom", label: "drives", arrowMode: "end" });
root.planet(coreEl, { id: "core", physics: { pinned: true } });
root.planet(domEl, { id: "dom" });
root.drag(domEl);
root.unfold();
// 卸载时调用 `root.destroy()` 释放监听与帧循环。
```

**快速上手（零构建 HTML Web Components）**

使用 `./node_modules/...` 时请通过本地 HTTP 服务打开（如 `npx serve`），或将 `importmap` 指向 CDN ESM（如 `https://esm.sh/@cinpecan/deponder-dom`）实现纯零安装 HTML：

```html
<style>
  [data-deponder-planet] {
    position: absolute;
    left: 50%;
    top: 50%;
    padding: 8px 14px;
    border-radius: 10px;
  }
</style>
<script type="importmap">
{
  "imports": {
    "@cinpecan/deponder-core": "./node_modules/@cinpecan/deponder-core/dist/index.js",
    "@cinpecan/deponder-dom": "./node_modules/@cinpecan/deponder-dom/dist/index.js"
  }
}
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

**声明式属性、样式与 Web 工程保证**

- **HTML 声明式属性**：
  - `<deponder-root>`：`preset`、`scale`
  - `<deponder-rubber>`：`from`、`to`、`label`、`arrow`、`insets`、`natural-length`、`elasticity`、`line-color`、`label-color`
  - 节点：`data-deponder-planet`、`data-deponder-pinned`、`data-deponder-mass`、`data-deponder-repulsion`、`data-deponder-elasticity`
  - 拖拽：`data-deponder-drag`、`data-deponder-touch-slop`
  - 自定义连线：`data-deponder-rubber="a:b"`（或 `data-deponder-start` / `data-deponder-end`）、`data-deponder-insets`、`data-deponder-natural-length`、`data-deponder-stretch`
- **样式与自定义连线**：向 `defaultRubber` / `<DeponderDefaultRubber />` 传入 `style={{ lineColor, lineThickness, arrowSize, labelColor, labelTextSize, labelBackgroundColor }}`，或配合 `root.rubber` / `useDeponderRubber` 与 `root.stretch` / `useDeponderStretch`。
- **Web 工程保证**：
  - **无损渲染变换**：仅修改 CSS 独立属性 `style.translate` / `scale` / `rotate`（`px == dp`，`density = 1.0`），绝不覆盖 `el.style.transform`。
  - **层叠上下文隔离**：自动在根容器设置 `isolation: isolate`，确保 `z-index: -1` 的连线始终稳定浮于实色背景之上。
  - **点击安全的指针捕获**：指针位移越过 `touchSlop` 后才调用 `setPointerCapture`，保护嵌套 `<button>` / `<a>` 点击不丢失。
  - **控制器接口**：`DeponderRootController` 提供 `setScale(scale)`、`syncLayout()`、`stepFrame(dtSeconds)` 与 `destroy()`。

</details>

## 常见避坑与画布组合建议

- **禁止挂载在强排布约束容器上**：`deponderRoot` 仅支持允许自由叠放的容器（`Box`、`FrameLayout`、`ZStack` 或设置了 `position: relative` 的 `<div>`）。强排布或虚拟化容器（`LinearLayout`、`RecyclerView`、`Row`/`Column`、`Lazy*`、`ScrollView`）、嵌套节点，或重复的 `planetId` / `EdgeKey(a, b)` 会与物理冲突或快速失败抛出 `IllegalStateException`。
- **Web 容器高度与 `position: relative`**：由于节点采用 `position: absolute`，根容器必须具备明确高度（如 `height: 520px`、`100vh` 或有高度约束的 flex 父容器），否则容器高度会塌陷为 `0px`。命令式 `deponderRoot(containerEl)` 会设置 `isolation: isolate`，但**不会**自动设置 `position: relative` — 请手动为 `containerEl` 添加（`<DeponderRoot>` 与 `<deponder-root>` 已自动处理）。
- **Android Fragment 生命周期**：在 `Fragment` 中调用 `deponderRoot(...)` 时，务必传入 `lifecycleOwner = viewLifecycleOwner`（而非 `this`），避免视图销毁后泄漏。
- **宽卡片长度预算与箭头折叠**：弹簧控制的是两端节点中心距，而安全区仅做视觉裁切；宽卡片或胶囊节点请确保 `naturalLengthDp >= halfWidth(start) + halfWidth(end) + desiredGapDp`（详见下方「连线几何、宽卡片长度预算与 `DeponderRubberInsets`」）。
- **与外部平移/缩放画布组合**：`submitScale` / `setScale` 调节有界舞台内的物理尺度；如需无限画布的平移与缩放，可将 `deponderRoot` 容器直接包裹在外部平移/缩放手势视口中。

## 物理参数、安全区与运行时控制

四端共享确定性的 `deponder-core` 预设（`DeponderDefaults.Presets`，Web 端为 `DeponderPresets`）与统一运行时控制接口：

| 预设 | 阻尼 | 边界 / 节点范围 | 弹簧刚度 | 适用特征 |
| :--- | :--- | :--- | :--- | :--- |
| `Balanced` | `1.45f` | `110dp` / `80dp` | `1.68f` | 通用均衡阻尼，一次轻度回弹后稳定 |
| `Crisp` | `2.6f` | `110dp` / `80dp` | `2.4f` | 更高阻尼与弹簧刚度，快速收敛 |
| `GalaxyInfinite` | `1.6f` | `INFINITE_RANGE` | `1.5f` | 全视口居中边界力与全局 `1/r²` 斥力 |

- **统一运行时控制**（Compose / SwiftUI `DeponderState`、Android View `DeponderController`、Web DOM `DeponderRootController`）：
  - **拓扑与全局物理**：`unfold()`（一次性拓扑理顺，支持含环图/树/孤岛并在首帧布局前自动延迟执行）、`updatePhysics(...)`、`submitScale(scale)`（Web 端为 `setScale(scale)`）、`submitRubberElasticity(elasticity)`、`setPinned(id, pinned)`
  - **命令式节点与状态**：`moveTo(id, x, y)`、`dragBy(id, dx, dy)`（坐标使用宿主容器单位：Compose、Android View 与 Web 为 `px`，SwiftUI 为 `pt`；物理配置参数统一使用 `dp`）、`setPressed(id, pressed)`、`bringToFront(id)`，以及可观测 / 只读的 `scale`、`isAwake`、`physics`

<details>
<summary><b>物理参数配置（<code>RootPhysics</code>、<code>PlanetPhysics</code>、<code>RubberPhysics</code>）</b></summary>

在 Kotlin 宿主端通过同一预设配置三类物理参数：

```kotlin
val preset = DeponderDefaults.Presets.Balanced
val rootPhysics = RootPhysics.fromPreset(preset)
val planetPhysics = PlanetPhysics.fromPreset(preset, pinned = false)
val rubberPhysics = RubberPhysics.fromPreset(preset)
```

> **SwiftUI 与 Web 端对应写法**：
> - **SwiftUI**：使用 `.balanced` / `.crisp` / `.galaxyInfinite`，或工厂方法 `RootPhysics.make(airDamping:wallRepulsionDp:)`、`PlanetPhysics.make(mass:repulsionRadiusDp:elasticity:pinned:)`、`RubberPhysics.auto(...)` / `.fixed(...)`。
> - **Web（TS/JS）**：直接传入 `"balanced"` / `DeponderPresets.balanced`，或普通对象 `{ airDamping, wallRepulsionDp }`、`{ mass, repulsionRadiusDp, elasticity, pinned }`、`{ elasticity, naturalLengthDp }`。

- **`RootPhysics`**：
  - `airDamping`（`1.45f`，`1/s`）：牛顿粘滞空气阻力系数，控制速度衰减快慢（`0f` 时无阻尼持续运动）。
  - `initScale`、`minScale`、`maxScale`：全局缩放倍率及边界约束（默认 `1.0f` / `0.5f` / `1.5f`）。
  - `wallRepulsionDp`（`110f`）：容器边缘内推缓冲区宽度（`dp`，设为 `INFINITE_RANGE = -1f` 可启用全视口居中力）；四边刚度可通过 `wallElasticityStart/Top/End/Bottom` 分别调节。
  - 衍生拷贝：`withAirDamping(...)`、`withScaleBounds(initScale, minScale, maxScale)`、`withWallRepulsionDp(...)`。
- **`PlanetPhysics`**：
  - `mass`（`2.293f`）：质点惯性质量。
  - `repulsionRadiusDp`（`80f`）：节点斥力显式生效半径（`dp`，不随连线数量隐式膨胀），设为 `INFINITE_RANGE`（`-1f`）时切换为无边界 `1/r²` 斥力场。
  - `elasticity`（`1.33f`）：力场刚度，正值相斥、负值相吸。
  - `pinned`（`false`）：固定节点位置，同时继续参与对邻近节点的作用力计算。
  - 衍生拷贝：`withMass(...)`、`withRepulsionRadiusDp(...)`、`withElasticity(...)`、`withPinned(...)`。
- **`RubberPhysics`**：
  - **内容自适应（默认）**：`RubberPhysics()`（`AUTO_LENGTH`）根据标签测量宽度动态计算静息长度：`RubberPhysics.auto(contentPaddingDp = 80f, minLengthDp = 110f, maxLengthDp = DeponderDefaults.INFINITE_RANGE, elasticity = 1.68f)`。
  - **固定长度**：`RubberPhysics.fixed(naturalLengthDp = 120f, elasticity = 1.68f)` 或 `RubberPhysics(elasticity = 1.68f, naturalLengthDp = 120f)`。
  - 衍生拷贝：`withElasticity(...)`、`withNaturalLengthDp(...)`、`withAutoLength(...)`。

</details>

<details>
<summary><b>连线几何、宽卡片长度预算与 <code>DeponderRubberInsets</code> 安全区模式</b></summary>

Deponder 将 `deponder-core` 的力学平衡与 UI 渲染层的视觉裁剪正交拆分：

- **`RubberPhysics` 约束两端节点中心的物理间距**：节点在内核中是纯质点，不受卡片自身宽高影响；`naturalLengthDp` 与 `RubberPhysics.auto(...)` 决定的都是两端节点**中心点之间**的平衡距离。
- **`DeponderRubberInsets` 仅在渲染层裁切视觉端点**：计算连线显示长度时仅沿连线方向扣减安全区距离，既不改变物理受力也不引发容器重排（`visibleSpanPx = max(0f, centerDistancePx - startInsetPx - endInsetPx)`）。
- **宽卡片与胶囊节点的长度预算**：对于宽胶囊或文字卡片，需令自然长度与斥力半径大于两端半宽之和（`naturalLengthDp >= halfWidth(start) + halfWidth(end) + desiredGapDp`），避免弹簧将卡片拉至重叠或把 `visibleSpanPx` 裁零。

| 预设 / 工厂方法 | 起点 → 终点 | 行为说明 |
| :--- | :--- | :--- |
| `Default` / `contour(gapDp)` | `CONTOUR` → `CONTOUR` | 沿圆角矩形轮廓裁切并外扩 `gapDp`（默认 `4dp`，亦支持 `contour(startDp, endDp)`） |
| `None` / `none()` | `NONE` → `NONE` | 直接连接两端节点中心；内置连线在 `NONE` 端不绘制箭头 |
| `fixed(insetDp)` | `FIXED` → `FIXED` | 按距节点中心的固定 `dp` 距离裁切（亦支持 `fixed(startDp, endDp)`） |
| `startOnly(gapDp)` | `CONTOUR` → `NONE` | 在 `startId` 轮廓外缘断开，并直连 `endId` 节点中心 |
| `endOnly(gapDp)` | `NONE` → `CONTOUR` | 从 `startId` 中心出发，终点箭头停在 `endId` 轮廓边缘 |

使用 `withStartNone()`、`withEndNone()`、`withStartContour(gapDp)`、`withEndContour(gapDp)`、`withStartFixed(insetDp)` 与 `withEndFixed(insetDp)` 可单独混合两端模式。

</details>

<details>
<summary><b>无 UI 物理内核 — <code>io.github.cinpecan:deponder-core:0.7.2</code>（KMP）与 <code>@cinpecan/deponder-core</code>（Web / Node）</b></summary>

**Kotlin Multiplatform（`SimulationWorld`）** — 支持 **Android**、**iOS**、**macOS（`macosArm64`）**、**Desktop（JVM 17）**、**Web（`wasmJs`）** 与 **JS（`browser` / `nodejs`）**：

```kotlin
// build.gradle.kts: implementation("io.github.cinpecan:deponder-core:0.7.2")
val world = SimulationWorld(RootPhysics().toEnvironmentSpec(density))
world.updateViewport(widthPx, heightPx)

world.syncTopology(
    planets = listOf(
        PlanetPhysics().toPlanetSpec("a", density),
        PlanetPhysics().toPlanetSpec("b", density),
    ),
    edges = listOf(RubberPhysics().toRubberSpec("a", "b", density)),
    initialPositionProvider = { Vec2(widthPx * 0.5f, heightPx * 0.5f) },
)
// 亦可增量管理：upsertPlanet / upsertRubber / removePlanet / removeRubber

world.unfold()
val keepStepping = world.step(dtSeconds, scale) // suspend fun — 请在协程中调用，或改用同步的 stepSync(...)
val body = world.bodies.first()                 // x, y, vx, vy, dx, dy
val pose = world.rubbers.first()                // centerX, centerY, rotationDeg
val visiblePx = pose.resolvedLength(DeponderRubberInsets.Default, density)
```

**Web / TypeScript（`DeponderWorld` + 零 GC `Float32Array` 快照）** — 面向 `<canvas>`、WebGL 与 Node.js：

```ts
import {
  DeponderPresets,
  DeponderWorld,
  PLANET_SNAPSHOT_STRIDE,
  RUBBER_SNAPSHOT_STRIDE,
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

## 从源码构建与测试

- **Kotlin / Android / Compose**：
  `./gradlew :deponder-core:jvmTest :deponder-compose:desktopTest :deponder:testDebugUnitTest`
- **Apple SwiftPM（macOS `arm64`，Xcode 16+）**：
  `./gradlew :deponder-core:assembleDeponderAppleSwiftPackage && DEPONDER_LOCAL_BINARY=1 swift test`
- **纯网页端（JS 桥接 + npm 包）**：
  `./gradlew :deponder-web-core:assembleDeponderWebCorePackage && npm --prefix web install && npm --prefix web run build && npm --prefix web test`

**社区与发布**：欢迎通过 [GitHub Issues](https://github.com/cinpeCan/Deponder/issues) 提交缺陷报告或需求建议，版本变更记录见 [GitHub Releases](https://github.com/cinpeCan/Deponder/releases)。

## 开源协议

本项目基于 Apache License 2.0 协议开源，完整条款见 [LICENSE](LICENSE)。

```text
Copyright (c) 2022-present, Cinpecan and Deponder Contributors.
Licensed under the Apache License, Version 2.0: https://www.apache.org/licenses/LICENSE-2.0
```
