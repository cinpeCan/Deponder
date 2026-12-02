import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(__dirname, "..");

function formatBytes(bytes) {
  return `${(bytes / 1024).toFixed(2)} KB (${bytes} B)`;
}

function measureBuffer(buf) {
  const gz = zlib.gzipSync(buf, { level: 9 });
  const br = zlib.brotliCompressSync(buf);
  return {
    raw: buf.length,
    gzip: gz.length,
    brotli: br.length,
  };
}

async function bundleAndMeasure(label, entryPoint) {
  const res = await build({
    entryPoints: [entryPoint],
    bundle: true,
    format: "esm",
    minify: true,
    treeShaking: true,
    write: false,
    platform: "browser",
    target: "es2022",
  });
  const code = res.outputFiles[0].contents;
  const text = Buffer.from(code).toString("utf8");
  const hasCoroutines =
    text.includes("CoroutineDispatcher") ||
    text.includes("kotlinx-coroutines") ||
    text.includes("kotlinx.coroutines");
  return {
    label,
    ...measureBuffer(code),
    hasCoroutines,
  };
}

const generatedDir = path.join(webRoot, "packages/core/generated");
const rawFiles = fs
  .readdirSync(generatedDir)
  .filter((f) => f.endsWith(".mjs") || f.endsWith(".d.mts") || f.endsWith(".d.ts"))
  .sort();

console.log("=== Raw KMP JS(IR) Generated Artifacts ===");
let totalRawJs = 0;
let totalGzipJs = 0;
for (const file of rawFiles) {
  const buf = fs.readFileSync(path.join(generatedDir, file));
  const stats = measureBuffer(buf);
  if (file.endsWith(".mjs")) {
    totalRawJs += stats.raw;
    totalGzipJs += stats.gzip;
  }
  console.log(
    `  ${file}: raw=${formatBytes(stats.raw)}, gzip=${formatBytes(stats.gzip)}, brotli=${formatBytes(stats.brotli)}`,
  );
}
console.log(
  `  [Total unminified .mjs]: raw=${formatBytes(totalRawJs)}, gzip=${formatBytes(totalGzipJs)}`,
);

console.log("\n=== Minified & Tree-Shaken ESM Bundles (esbuild) ===");
const targets = [
  await bundleAndMeasure(
    "KMP bridge only (deponder-core-bridge.mjs)",
    path.join(generatedDir, "deponder-core-bridge.mjs"),
  ),
  await bundleAndMeasure(
    "@cinpecan/deponder-core (ESM + TS wrapper)",
    path.join(webRoot, "packages/core/dist/index.js"),
  ),
  await bundleAndMeasure(
    "@cinpecan/deponder-dom (ESM + core + DOM + Web Components)",
    path.join(webRoot, "packages/dom/dist/index.js"),
  ),
];

for (const item of targets) {
  console.log(
    `  ${item.label}:\n` +
      `    min=${formatBytes(item.raw)} | gzip=${formatBytes(item.gzip)} | brotli=${formatBytes(item.brotli)} | coroutinesPresent=${item.hasCoroutines}`,
  );
}
