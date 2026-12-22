import { describe, expect, it } from 'vitest'
import { isRouteHiddenBlock, isSettingsTabHiddenBlock } from '@/services/lego_blocks/units/hiddenSurfacesBlock'

// Someone who clones the repository and builds it has no owner's private folder, and must not
// see the owner's pages: Reading and si-research (2026-12-18, seen on a new person's build).
describe('what a build leaves out', () => {
  it("hides the owner's pages from a build without the private folder", () => {
    for (const route of ['/reading', '/textbooks', '/si-research']) expect(isRouteHiddenBlock(route, false)).toBe(true)
    expect(isSettingsTabHiddenBlock('si_research', false)).toBe(true)
  })

  it("shows them in the owner's build", () => {
    for (const route of ['/reading', '/textbooks', '/si-research']) expect(isRouteHiddenBlock(route, true)).toBe(false)
    expect(isSettingsTabHiddenBlock('si_research', true)).toBe(false)
  })

  it('leaves everyone\'s pages alone', () => {
    for (const route of ['/thinking-space', '/thinking-organizer', '/tools', '/vault-graph']) expect(isRouteHiddenBlock(route, false)).toBe(false)
    expect(isSettingsTabHiddenBlock('theme', false)).toBe(false)
  })
})
