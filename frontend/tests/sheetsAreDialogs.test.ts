// A sheet over the page says so: without the role and `aria-modal` a screen reader was not told that a sheet had opened,
// ⌘F went to the search field of the page behind and F6 went out of the sheet.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'

const SRC = join(__dirname, '..', 'src')
/** The surface itself, which only holds what others draw. */
const HOLDER = 'OverlaySurfaceBlock.tsx'

it('everything drawn on an OverlaySurfaceBlock is a dialog with a name, or a menu', () => {
  const sheets = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
    .filter(file => file.endsWith('.tsx') && !file.includes('personal_extension') && !file.endsWith(HOLDER))
    .map(file => ({ file, text: readFileSync(join(SRC, file), 'utf8') }))
    .filter(({ text }) => text.includes('<OverlaySurfaceBlock'))
  expect(sheets.length).toBeGreaterThan(5)
  const unsaid = sheets.filter(({ text }) => !/role="menu"/.test(text) && !/role="dialog"\s+aria-modal="true"[^>]*?\saria-label=/.test(text))
  expect(unsaid.map(({ file }) => file)).toEqual([])
})
