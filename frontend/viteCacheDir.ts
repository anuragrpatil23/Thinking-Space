/**
 * Where a dev server keeps its prebuilt packages: in this checkout, one folder for each port asked for.
 *
 * Never Vite's default, `node_modules/.vite`. Git worktrees share `node_modules` by a symlink, so every
 * worktree's server wrote to that one folder. A server knows its packages by a hash it holds in memory;
 * when another one rewrote the files, the first handed out one package at two addresses, and the browser
 * ran two copies of it: "multiple instances of @codemirror/state are loaded", "Invalid hook call", or
 * "Failed to fetch dynamically imported module", on some loads and not on others (2026-12-22).
 *
 * `TS_VITE_CACHE_DIR` names another folder. Relative paths are from this folder.
 */
export function viteCacheDir(argv: string[], env: Record<string, string | undefined>): string {
  if (env.TS_VITE_CACHE_DIR) return env.TS_VITE_CACHE_DIR
  const at = argv.findIndex(arg => arg === '--port' || arg.startsWith('--port='))
  const port = at < 0 ? '' : argv[at].includes('=') ? argv[at].slice('--port='.length) : argv[at + 1] ?? ''
  return /^\d+$/.test(port) ? `.cache/vite-${port}` : '.cache/vite'
}
