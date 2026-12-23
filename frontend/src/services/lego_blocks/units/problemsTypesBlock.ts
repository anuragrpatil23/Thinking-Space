/** One file of this Mac's error log, as Settings, About shows it (electron/src/lego_blocks/problemStoreBlock.ts). */
export interface ProblemBlock {
  name: string
  /** `stopped`: the app ended without closing and macOS has no crash report of it. `errors`: one day's errors. */
  kind: 'page' | 'helper' | 'app' | 'stopped' | 'errors'
  /** Local time, `2026-12-23T14:03:11`. */
  at: string
  title: string
  text: string
}
