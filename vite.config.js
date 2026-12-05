import { defineConfig } from 'vite';
import cesium from 'vite-plugin-cesium';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

// Build identity for reports: package version, git commit (GITHUB_SHA in CI), build time.
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
let commit = process.env.GITHUB_SHA || null;
if (!commit) { try { commit = execSync('git rev-parse HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { commit = null; } }
const BUILD = { version: pkg.version, commit, builtAt: new Date().toISOString() };

// vite-plugin-cesium adds the CesiumJS <script> and stylesheet to every page.
// Only the expert planner uses CesiumJS, so keep the guided page light.
const cesiumPlugin = cesium();
const injectCesium = cesiumPlugin.transformIndexHtml;
cesiumPlugin.transformIndexHtml = function (html, ctx) {
  const page = ctx?.filename || ctx?.path || '';
  return page.endsWith('planner.html') ? injectCesium.call(this, html, ctx) : undefined;
};

// BASE_PATH lets the GitHub Pages build serve the app from /<repository-name>/.
export default defineConfig({
  base: process.env.BASE_PATH || '/',
  plugins: [cesiumPlugin],
  define: { __LSP_BUILD__: JSON.stringify(BUILD) },
  // Dev server listens on localhost only. To test on a phone over Wi-Fi, opt in
  // with `npm run dev -- --host` (anyone on that network can then reach it).
  server: { port: 5174 },
  preview: { port: 4174 },
  build: {
    chunkSizeWarningLimit: 800, // three.js on its own is ~750 kB (193 kB gzipped)
    // Two pages: the guided beginner flow (index.html) and the expert planner.
    // Big libraries get their own chunks, so they stay cached between updates.
    rollupOptions: {
      input: { main: 'index.html', planner: 'planner.html', labs: 'labs.html' },
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three')) return 'three';
          if (id.includes('node_modules/astronomy-engine')) return 'astronomy';
          if (id.includes('/src/data/')) return 'site-data';
          return undefined;
        },
      },
    },
  },
});
