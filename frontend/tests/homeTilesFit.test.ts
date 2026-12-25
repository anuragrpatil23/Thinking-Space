// @vitest-environment jsdom
// How many notes the iPhone's second screen names, and what makes way for them.
import { expect, it } from 'vitest'
import { fitHomeTilesBlock } from '@/components/lego_blocks/units/homeTilesFitBlock'

/** A screen with the other tiles `rest` tall below the notes. */
function fit({ wide, tall, top, bottom, rest = 320, grow = 1 }: { wide: number; tall: number; top: number; bottom: number; rest?: number; grow?: number }) {
  const stage = document.createElement('div')
  document.body.replaceChildren(stage)
  stage.style.setProperty('--ltm-safe-top', `${top}px`)
  stage.style.setProperty('--ltm-safe-bottom', `${bottom}px`)
  stage.style.setProperty('--grow-text', String(grow))
  const notes = () => (stage.dataset.notes === 'none' ? 0 : parseFloat(stage.style.getPropertyValue('--notes-tall')))
  const tiles = { get offsetHeight() { return rest + notes() } } as HTMLElement
  const place = fitHomeTilesBlock({ stage, tiles, sceneTall: Math.round((wide - 24) * 240 / 520), screenTall: tall })
  return { notes: notes(), hasScene: place ? place.sceneTop > -21 : null, end: place && place.tilesTop + tiles.offsetHeight }
}

it.each([
  ['Pro Max', { wide: 440, tall: 956, top: 62, bottom: 34 }, 247, true],
  ['18 Pro', { wide: 402, tall: 874, top: 62, bottom: 34 }, 202, true],
  ['16', { wide: 393, tall: 852, top: 59, bottom: 34 }, 202, true],
  ['14', { wide: 390, tall: 844, top: 47, bottom: 34 }, 202, true],
  ['mini', { wide: 375, tall: 812, top: 50, bottom: 34 }, 138, true],
  ['SE', { wide: 375, tall: 667, top: 20, bottom: 0 }, 247, false],
  ['18 Pro, the largest text', { wide: 402, tall: 874, top: 62, bottom: 34, rest: 500, grow: 1.7 }, 202, false],
] as const)('%s', (_name, screen, notes, hasScene) => {
  const found = fit(screen)
  expect(found).toMatchObject({ notes, hasScene })
  // Clear of the dock
  expect(found.end).toBeLessThanOrEqual(screen.tall - screen.bottom - 62)
})

it('turned there is no room: the notes go, and the tiles stand as without them', () => {
  expect(fit({ wide: 874, tall: 402, top: 0, bottom: 21 })).toEqual({ notes: 0, hasScene: null, end: null })
})
