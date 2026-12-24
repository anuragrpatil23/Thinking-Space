// The drawer of the iPhone and iPad is a list in Swift: it calls each place what the Mac's rail calls it.
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { PRIMARY_NAV_ITEMS, VAULT_GRAPH_NAV_ITEM } from '@/components/lego_blocks/units/appShellPartsBlock'

it('one name for one place, in the drawer and the rail', () => {
  const swift = readFileSync('ios/App/App/RailView.swift', 'utf8')
  const native = new Map([...swift.matchAll(/RailTab\(id: "([^"]+)",\s+title: "([^"]+)"/g)].map(([, to, title]) => [to, title]))
  expect(native.size).toBeGreaterThan(4)
  for (const { to, label } of [...PRIMARY_NAV_ITEMS, VAULT_GRAPH_NAV_ITEM]) if (native.has(to)) expect(native.get(to)).toBe(label)
  expect(native.get('/thinking-space')).toBe('Thinking Space')
})
