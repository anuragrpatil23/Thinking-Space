// Where the tiles of the iPhone's second screen land, and how tall its latest notes are.

/** Four notes, three, the last one with its first lines: LatestNotesWidgetBlock goes by its height, and names only as
 *  many as fit whole. With larger text the same heights hold fewer names, and the last note's lines would be cut. */
const NOTES_TALL = [247, 202, 138]
const NAMES_TALL = [247, 202]
const GAP_SCENE_TITLE = 26
const SMALL_TITLE = 24
const GAP_TITLE_TILES = 26
/** So far the scene may go up past the top: its own sky is empty there. */
const EMPTY_SKY = 20
/** The dock at its full height, 52px over the safe area, as it stands when one comes back; and air above it. */
const DOCK = 62

export interface TilesPlaceBlock { sceneTop: number; titleTop: number; tilesTop: number }

/** The most notes there is room for under the scene; without room for one, the scene and the greeting leave this
 *  screen. Null when even that is not enough: the notes are gone then, and the tiles stand as they do without them. */
export function fitHomeTilesBlock({ stage, tiles, sceneTall, screenTall }: {
  stage: HTMLElement
  tiles: HTMLElement
  sceneTall: number
  screenTall: number
}): TilesPlaceBlock | null {
  const said = getComputedStyle(stage)
  const px = (name: string) => parseFloat(said.getPropertyValue(name)) || 0
  const grow = px('--grow-text') || 1
  const safeTop = px('--ltm-safe-top')
  const end = screenTall - px('--ltm-safe-bottom') - DOCK
  const underScene = sceneTall + GAP_SCENE_TITLE + SMALL_TITLE + GAP_TITLE_TILES
  delete stage.dataset.notes
  for (const withScene of [true, false]) {
    for (const tall of grow > 1.1 ? NAMES_TALL : NOTES_TALL) {
      stage.style.setProperty('--notes-tall', `${tall}px`)
      const spare = end - tiles.offsetHeight - (withScene ? underScene : safeTop + 12)
      if (spare < (withScene ? -EMPTY_SKY : 0)) continue
      // Of the room left over a third goes above, as without the notes
      const top = Math.round(spare > 0 ? spare * 0.34 : spare)
      if (withScene) return { sceneTop: top, titleTop: top + sceneTall + GAP_SCENE_TITLE, tilesTop: top + underScene }
      const away = -(sceneTall + safeTop + 80)
      return { sceneTop: away, titleTop: away, tilesTop: safeTop + 12 + top }
    }
  }
  stage.dataset.notes = 'none'
  return null
}
