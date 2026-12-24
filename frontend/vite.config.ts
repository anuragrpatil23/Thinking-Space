import { realpathSync } from 'node:fs'
import { defineConfig, searchForWorkspaceRoot } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'
import { appIdentityPlugin } from './appIdentityPlugin'
import { drawingFontsPlugin } from './drawingFontsPlugin'
import { viteCacheDir } from './viteCacheDir'
import { modelDiagramEnginePlugin } from './modelDiagramEnginePlugin'

// Electron and Capacitor builds use relative paths so assets load from the app dir.
// For web, use the /thinking-space/ prefix.
// `pages` is the static GitHub Pages build: relative paths and hash routes, so
// it works under any URL prefix and a refresh never asks the host for a route
// it cannot serve.
const buildTarget = process.env.BUILD_TARGET // 'electron' | 'capacitor' | 'pages' | undefined
const isLocalBuild = buildTarget === 'electron' || buildTarget === 'capacitor'
const isPagesBuild = buildTarget === 'pages'

// The static Pages build's Content-Security-Policy. Pages cannot set headers,
// so it ships as a <meta> tag. The page may talk only to its own origin: no
// outside fetches, images or frames, so even a script that got in could not
// send the vault anywhere. That is why RSS, the Web tab, AI and Google are left
// out of this build (staticWebBuildBlock.ts). Mirrors the Electron production
// policy (electron/src/lego_blocks/contentPolicyBlock.ts), minus its outbound allowances.
const PAGES_CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  // React inline style props; see the Electron policy for why this stays.
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "media-src 'self' data: blob:",
  "connect-src 'self' data: blob:",
  "worker-src 'self' blob:",
  // Vault HTML pages render in a sandboxed blob: iframe (HtmlDocumentBlock).
  "frame-src blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ')

export default defineConfig({
  base: isLocalBuild || isPagesBuild ? './' : '/thinking-space/',
  define: {
    'import.meta.env.VITE_HASH_ROUTER': JSON.stringify(isPagesBuild ? 'true' : ''),
    // A tab's SQL engine (DuckDB, 36 MB of wasm) ships in the desktop build only; elsewhere the code that loads it is dropped.
    'import.meta.env.VITE_TAB_SQL': JSON.stringify(buildTarget === 'electron' ? 'true' : ''),
  },
  // Every dev server keeps its prebuilt packages to itself (viteCacheDir.ts says what goes wrong otherwise).
  cacheDir: viteCacheDir(process.argv, process.env),
  plugins: [
    react(),
    // A dev server reads the Tailwind and PostCSS configs only when it starts: one left running across a change
    // to them served the old styles for days, every named size falling back to 16 px (2026-12-18). It restarts
    // itself on such a change instead, so the page in the browser always matches the code.
    {
      name: 'thinking-space-restart-on-style-config',
      apply: 'serve' as const,
      configureServer(server) {
        const configs = ['tailwind.config.js', 'postcss.config.js'].map(name => path.resolve(__dirname, name))
        server.watcher.add(configs)
        server.watcher.on('change', (file) => {
          if (configs.includes(path.resolve(file))) {
            server.config.logger.info(`${path.basename(file)} changed: restarting so the styles match`)
            void server.restart()
          }
        })
      },
    },
    modelDiagramEnginePlugin(),
    drawingFontsPlugin(),
    // The kit's files (src/kit, and its first address) only hand pieces on. Said so, the build takes from it what a file uses and no more. Without
    // this a tab's `tab.tsx`, which is read at startup for its name and icon, brings every piece of the kit along.
    {
      name: 'thinking-space-kit-hands-on',
      apply: 'build' as const,
      transform: (_code: string, id: string) => (/\/src\/(?:components\/)?kit\/(?:index|\w+Kit)\.ts$/.test(id) ? { moduleSideEffects: false } : null),
    },
    appIdentityPlugin({ off: isPagesBuild }),
    // The reference tabs are code to read and copy, not tabs anyone is offered. A dev server started with
    // SHOW_REFERENCE_TABS=1 (`npm run look -- --references`) lists them beside the examples, to see a kit piece working.
    process.env.SHOW_REFERENCE_TABS === '1' && {
      name: 'thinking-space-show-reference-tabs',
      apply: 'serve' as const,
      enforce: 'pre' as const,
      transform: (code: string, id: string) => (id.endsWith('/units/personalTabsBlock.ts') ? code.replace("personal_extension/example-tabs/*/tab.{ts,tsx}'", "personal_extension/{example,reference}-tabs/*/tab.{ts,tsx}'") : null),
    },
    isPagesBuild && {
      name: 'thinking-space-pages-csp',
      transformIndexHtml: () => [
        { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: PAGES_CSP }, injectTo: 'head-prepend' as const },
      ],
    },
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    // In a worktree node_modules is a link to the main checkout's, outside this one: without its real place here the fonts are refused (403).
    fs: { allow: [searchForWorkspaceRoot(__dirname), realpathSync(path.resolve(__dirname, 'node_modules'))] },
  },
  build: {
    // Skip gzip size computation — saves ~3s per build and removes the size wall in output
    reportCompressedSize: false,
    // Suppress chunk-size warnings (large deps like Excalidraw/heic2any are expected)
    chunkSizeWarningLimit: 10000,
    // Use esnext for local builds — Electron ships a recent Chromium, no legacy transforms needed
    target: isLocalBuild ? 'esnext' : undefined,
    // With two entry pages the module-preload polyfill becomes a shared chunk the app's
    // first screen would preload (docs/contracts/STARTUP-PERFORMANCE.md). Electron's
    // Chromium preloads modules natively, so its build needs no polyfill at all.
    modulePreload: buildTarget === 'electron' ? { polyfill: false } : undefined,
    rollupOptions: {
      // The desktop app also builds its document reader page (document-reader.html):
      // the PDF, spreadsheet and zip readers, run in a sandboxed hidden window. Only
      // that page imports them statically, so the app's own startup never loads them.
      input: buildTarget === 'electron'
        ? { main: path.resolve(__dirname, 'index.html'), documentReader: path.resolve(__dirname, 'document-reader.html') }
        : undefined,
      output: {
        // Split heavy vendor dependencies into separate chunks for better caching
        // and smaller initial bundle size
        // Only split vendors that are genuinely needed at startup. Heavy libs
        // (Excalidraw, pdfjs, CodeMirror, recharts) are reached exclusively via
        // dynamic import boundaries, so Rollup already splits them into lazy
        // chunks — listing them here would force them back into the entry's
        // static import graph (object-form manualChunks preserves side-effect
        // ordering by importing the chunk eagerly).
        manualChunks: {
          'vendor-react': ['react', 'react-dom', 'react-router-dom'],
          'vendor-dexie': ['dexie'],
        },
      },
    },
  },
})
