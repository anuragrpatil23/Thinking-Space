// @vitest-environment jsdom
import { expect, it } from 'vitest'
import { DRAWING_KIT_CORE_CALLS_BLOCK } from '@/services/lego_blocks/units/drawingComponentsBlock'

it("the list of the drawing kit's own calls is the kit's", async () => {
  await import('@/services/lego_blocks/integrations/drawingKitEntryBlock')
  const kit = (window as unknown as { kit: Record<string, unknown> }).kit
  expect([...DRAWING_KIT_CORE_CALLS_BLOCK].sort()).toEqual(Object.keys(kit).sort())
})
