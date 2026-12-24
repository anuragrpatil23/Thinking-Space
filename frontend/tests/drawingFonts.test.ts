import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { withoutSpareFontsBlock } from '../drawingFontsPlugin'

const DIST = join(__dirname, '../node_modules/@excalidraw/excalidraw/dist/prod')

it('a drawing asks no foreign site for its letters, and the app brings every one of them', () => {
  const found = readdirSync(DIST).filter(name => name.endsWith('.js')).map(name => readFileSync(join(DIST, name), 'utf8')).filter(code => code.includes('ASSETS_FALLBACK_URL'))
  expect(found).toHaveLength(1)
  expect(withoutSpareFontsBlock(found[0])).not.toMatch(/new URL\(\w+,\w+\.ASSETS_FALLBACK_URL\)/)
  for (const family of readdirSync(join(DIST, 'fonts'))) {
    for (const file of readdirSync(join(DIST, 'fonts', family))) expect(existsSync(join(__dirname, '../public/fonts', family, file)), `${family}/${file}`).toBe(true)
  }
  expect(() => withoutSpareFontsBlock('x.ASSETS_FALLBACK_URL')).toThrow('Excalidraw')
})
