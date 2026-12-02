import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import { execSync } from "node:child_process";
import * as esbuild from "esbuild";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(__dirname, "..");
const playgroundDir = path.join(webRoot, "playground");
const distDir = path.join(playgroundDir, "dist");
const assetsDir = path.join(distDir, "assets");
const isServe = process.argv.includes("--serve");

function ensureWorkspaceBuilt() {
  const coreEntry = path.join(webRoot, "packages/core/dist/index.js");
  const domEntry = path.join(webRoot, "packages/dom/dist/index.js");
  if (!fs.existsSync(coreEntry) || !fs.existsSync(domEntry)) {
    console.log("Building @cinpecan/deponder-core and @cinpecan/deponder-dom...");
    execSync("npm run build --workspace=@cinpecan/deponder-core && npm run build --workspace=@cinpecan/deponder-dom", {
      cwd: webRoot,
      stdio: "inherit",
    });
  }
}

function copyStaticShell() {
  fs.mkdirSync(assetsDir, { recursive: true });
  fs.copyFileSync(path.join(playgroundDir, "index.html"), path.join(distDir, "index.html"));
  fs.copyFileSync(path.join(playgroundDir, "favicon.svg"), path.join(distDir, "favicon.svg"));
  fs.writeFileSync(path.join(distDir, ".nojekyll"), "", "utf8");
}

ensureWorkspaceBuilt();
fs.rmSync(distDir, { recursive: true, force: true });
fs.mkdirSync(assetsDir, { recursive: true });

const sharedBuildOptions = {
  entryPoints: {
    main: path.join(playgroundDir, "src/main.ts"),
    styles: path.join(playgroundDir, "src/styles.css"),
  },
  outdir: assetsDir,
  bundle: true,
  minify: !isServe,
  treeShaking: true,
  format: "esm",
  platform: "browser",
  target: "es2022",
  sourcemap: isServe ? "inline" : false,
  logLevel: "info",
};

if (isServe) {
  const ctx = await esbuild.context({
    ...sharedBuildOptions,
    plugins: [
      {
        name: "playground-static-sync",
        setup(build) {
          build.onEnd(() => copyStaticShell());
        },
      },
    ],
  });
  await ctx.watch();
  const server = await ctx.serve({
    servedir: distDir,
    port: 4173,
    host: "127.0.0.1",
  });
  console.log(`Deponder Playground running at http://${server.host}:${server.port}/`);
} else {
  await esbuild.build(sharedBuildOptions);
  copyStaticShell();
  const jsBuf = fs.readFileSync(path.join(assetsDir, "main.js"));
  const cssBuf = fs.readFileSync(path.join(assetsDir, "styles.css"));
  const jsGz = zlib.gzipSync(jsBuf, { level: 9 });
  const jsBr = zlib.brotliCompressSync(jsBuf);
  const cssGz = zlib.gzipSync(cssBuf, { level: 9 });

  console.log(
    `Built web/playground/dist:\n` +
      `  main.js:    min=${(jsBuf.length / 1024).toFixed(2)} KB | gzip=${(jsGz.length / 1024).toFixed(2)} KB | brotli=${(jsBr.length / 1024).toFixed(2)} KB\n` +
      `  styles.css: min=${(cssBuf.length / 1024).toFixed(2)} KB | gzip=${(cssGz.length / 1024).toFixed(2)} KB`,
  );
}
