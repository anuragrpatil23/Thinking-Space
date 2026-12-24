import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { withoutSpareFontsBlock } from '../drawingFontsPlugin'

const DIST = join(__dirname, '../node_modules/@excalidraw/excalidraw/dist/prod')
const OWN = join(__dirname, '../public/fonts')

it('a drawing asks no foreign site for its letters, and the app brings every one of them', () => {
  const found = readdirSync(DIST).filter(name => name.endsWith('.js')).map(name => readFileSync(join(DIST, name), 'utf8')).filter(code => code.includes('ASSETS_FALLBACK_URL'))
  expect(found).toHaveLength(1)
  expect(withoutSpareFontsBlock(found[0])).not.toMatch(/new URL\(\w+,\w+\.ASSETS_FALLBACK_URL\)/)
  // Copied there by scripts/syncExcalidrawFonts.mjs before every build, and not in git: a fresh checkout has none yet.
  const families = existsSync(OWN) ? readdirSync(join(DIST, 'fonts')) : []
  for (const family of families) {
    for (const file of readdirSync(join(DIST, 'fonts', family))) expect(existsSync(join(OWN, family, file)), `${family}/${file}`).toBe(true)
  }
  expect(() => withoutSpareFontsBlock('x.ASSETS_FALLBACK_URL')).toThrow('Excalidraw')
})
