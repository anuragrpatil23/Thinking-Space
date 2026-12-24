// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { setAboutPanelOptions: () => undefined, once: () => undefined }, BrowserWindow: class {}, dialog: {}, Menu: {} }))
vi.mock('../electron/src/lego_blocks/appIdentityBlock', () => ({ displayNameBlock: () => 'Look', PLATFORM_NAME_BLOCK: 'Look' }))
vi.mock('../electron/src/lego_blocks/cliProvisionBlock', () => ({ provisionCliBlock: async () => ({}) }))
vi.mock('../electron/src/lego_blocks/problemsBlock', () => ({ showProblemsInFinderBlock: () => undefined }))
const { appMenuBarTemplateBlock, pressKeyScriptBlock } = await import('../electron/src/lego_blocks/appMenusBlock')

type Item = { accelerator?: unknown; submenu?: unknown }

describe('the menu bar', () => {
  it('gives no key to two items', () => {
    const keys = (items: Item[]): string[] => items.flatMap((item) => [
      ...(typeof item.accelerator === 'string' ? [item.accelerator] : []),
      ...(Array.isArray(item.submenu) ? keys(item.submenu as Item[]) : []),
    ])
    const found = keys(appMenuBarTemplateBlock(() => undefined) as Item[])
    expect(found.length).toBeGreaterThan(8)
    expect(new Set(found).size).toBe(found.length)
  })

  it('presses a key where the focus is, and says whether the page took it', () => {
    const field = document.body.appendChild(document.createElement('input'))
    field.focus()
    const seen: Array<[EventTarget | null, string, boolean]> = []
    let isTaken = true
    const listen = (event: KeyboardEvent) => { seen.push([event.target, event.code, event.metaKey]); if (isTaken) event.preventDefault() }
    window.addEventListener('keydown', listen)
    const script = pressKeyScriptBlock({ key: 'k', code: 'KeyK' }, true)
    expect(window.eval(script)).toBe(true)
    isTaken = false
    expect(window.eval(script)).toBe(false)
    expect(seen).toEqual([[field, 'KeyK', true], [field, 'KeyK', true]])
    window.removeEventListener('keydown', listen)
  })
})
