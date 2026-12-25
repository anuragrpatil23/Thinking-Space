// The icon store (appIconsBlock.ts, its notes in appIconNotesBlock.ts) is the one place a named
// thing gets its icon. This fails when a place in the store is drawn on the rail, ⌘K or Settings with
// another icon, or when two meanings share one icon with no note saying why. It never fails for an icon the store has no meaning for:
// anyone may still import any lucide icon, or draw their own, for something the store does not name.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { slashPathBlock } from './helpers/slashPathBlock'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { APP_ICON_NOTES, APP_ICON_PLACES, type AppIconMeaningBlock } from '@/components/lego_blocks/units/ui/appIconNotesBlock'
import { PRIMARY_NAV_ITEMS, VAULT_GRAPH_NAV_ITEM } from '@/components/lego_blocks/units/appShellPartsBlock'

const SRC = join(__dirname, '../src')
const meanings = Object.keys(APP_ICONS) as AppIconMeaningBlock[]

const placeOfRoute = new Map<string, AppIconMeaningBlock>()
const placeOfSettingsPage = new Map<string, AppIconMeaningBlock>()
for (const [meaning, at] of Object.entries(APP_ICON_PLACES) as Array<[AppIconMeaningBlock, { route?: string; settingsPage?: string }]>) {
  if (at.route) placeOfRoute.set(at.route, meaning)
  if (at.settingsPage) placeOfSettingsPage.set(at.settingsPage, meaning)
}

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) { if (name !== 'node_modules') sourceFiles(path, out) } else if (/\.(ts|tsx)$/.test(name) && !/\.test\./.test(name)) out.push(path)
  }
  return out
}

describe('the icon store', () => {
  it('has a note for every meaning, and a note only for a meaning it has', () => {
    expect(meanings.filter(meaning => !APP_ICON_NOTES[meaning]?.trim())).toEqual([])
    expect(Object.keys(APP_ICON_NOTES).filter(meaning => !meanings.includes(meaning as AppIconMeaningBlock))).toEqual([])
  })

  it('holds only icons', () => {
    expect(meanings.filter(meaning => !['function', 'object'].includes(typeof APP_ICONS[meaning]))).toEqual([])
  })

  it('gives two meanings one icon only when a note says why', () => {
    const unexplained: string[] = []
    meanings.forEach((a, i) => meanings.slice(i + 1).forEach(b => {
      if (APP_ICONS[a] !== APP_ICONS[b]) return
      if (!APP_ICON_NOTES[a].includes(`\`${b}\``) && !APP_ICON_NOTES[b].includes(`\`${a}\``)) unexplained.push(`${a} and ${b}`)
    }))
    expect(unexplained).toEqual([])
  })

  it('names only routes and Settings pages that belong to a meaning it has', () => {
    expect(Object.keys(APP_ICON_PLACES).filter(meaning => !(meaning in APP_ICONS))).toEqual([])
  })

  it('draws each place on the rail with its icon', () => {
    const wrong = [...PRIMARY_NAV_ITEMS, VAULT_GRAPH_NAV_ITEM]
      .filter(item => placeOfRoute.has(item.to) && item.icon !== APP_ICONS[placeOfRoute.get(item.to)!])
      .map(item => item.to)
    expect(wrong).toEqual([])
  })

  // An entry for a place written as `{ to: '/thinking-space', …, icon: X }` (the rail, ⌘K, the phone
  // drawer, any list of places) or, in a Settings file, `{ id: 'explorer', …, icon: X }` must take
  // its icon from the store by name, so changing the store changes it.
  it('takes every place entry\'s icon from the store', () => {
    const wrong: string[] = []
    for (const file of sourceFiles(SRC)) {
      if (/appIcon(s|Notes)Block\.ts$/.test(file)) continue
      const text = readFileSync(file, 'utf-8')
      const isSettings = /settings/i.test(slashPathBlock(SRC, file).split('/').pop()!)
      for (const match of text.matchAll(/\b(to|id):\s*'([^']+)'[^{}\n]*?\bicon:\s*([\w.]+)/g)) {
        const [, key, address, icon] = match
        const meaning = key === 'to' ? placeOfRoute.get(address) : isSettings ? placeOfSettingsPage.get(address) : undefined
        if (meaning && icon !== `APP_ICONS.${meaning}`) wrong.push(`${slashPathBlock(SRC, file)}: ${address} draws ${icon}, not APP_ICONS.${meaning}`)
      }
    }
    expect(wrong).toEqual([])
  })
})
