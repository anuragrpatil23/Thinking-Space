/** Excalidraw lists a spare address for each of its 230 font files, on a foreign site. */
const SPARE = /return (\w+)\.push\(new URL\(\w+,\w+\.ASSETS_FALLBACK_URL\)\),\1\}/g

/** Only the fonts that come with the app (public/fonts) are left. Throws when Excalidraw wrote it another way. */
export function withoutSpareFontsBlock(code: string): string {
  if (!code.includes('ASSETS_FALLBACK_URL')) return code
  if ((code.match(SPARE) ?? []).length !== 1) throw new Error('drawingFontsPlugin.ts: Excalidraw names its spare fonts in another way now. Look for ASSETS_FALLBACK_URL in its code and change SPARE.')
  return code.replace(SPARE, 'return $1}')
}

/** The app's rules refuse that site, and every refusal stood in the error log: 230 at once for one drawing (2026-12-24). */
export function drawingFontsPlugin() {
  return {
    name: 'thinking-space-drawing-fonts',
    apply: 'build' as const,
    enforce: 'pre' as const,
    transform: (code: string, id: string) => (id.includes('/@excalidraw/excalidraw/dist/') && code.includes('ASSETS_FALLBACK_URL') ? { code: withoutSpareFontsBlock(code), map: null } : null),
  }
}
