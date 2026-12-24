import type { EpubPageCopiesBlock, GhostSpecBlock } from '@/components/lego_blocks/units/epubPageCopiesBlock'

const FLIP_DURATION_MS_BLOCK = 620
/* Leaves the page promptly: a slow start left it hanging a few degrees off
   flat, which read as the page warping rather than turning. */
const FLIP_EASING_BLOCK = 'cubic-bezier(0.3, 0.15, 0.2, 1)'

/* The leaf: turns around the spine (its left edge going forward, its right
   edge going back), with the outgoing page on the front and the incoming
   page on the back. A copy of the page that stays covers its side. */
export function buildEpubSpreadTurnBlock({ copies, stage, direction, paper, night }: {
  copies: EpubPageCopiesBlock
  stage: HTMLElement
  direction: 1 | -1
  paper: string
  night: boolean
}) {
  const { size, stageRect, sheetWidth, sheetHeight, spine, docAtBlock, windowForBlock, makeGhostBlock, created } = copies
  const leafWidth = sheetWidth
  const leafLeft = direction > 0 ? spine : 0
  const playBlock = (leaf: HTMLElement, frontShade: HTMLElement, backShade: HTMLElement) => ({
    movesSpine: false,
    fadesSpineIn: true,
    play: (): Animation => {
      const timing = { duration: FLIP_DURATION_MS_BLOCK, easing: FLIP_EASING_BLOCK }
      const motion = leaf.animate([{ transform: 'rotateY(0deg)' }, { transform: `rotateY(${direction > 0 ? -180 : 180}deg)` }], timing)
      frontShade.animate([{ opacity: 0 }, { opacity: 1, offset: 0.5 }, { opacity: 1 }], timing)
      backShade.animate([{ opacity: 1 }, { opacity: 1, offset: 0.5 }, { opacity: 0 }], timing)
      return motion
    },
  })

  const leaf = document.createElement('div')
  Object.assign(leaf.style, {
    position: 'absolute',
    left: `${leafLeft}px`,
    top: '0',
    width: `${leafWidth}px`,
    height: `${sheetHeight}px`,
    transformStyle: 'preserve-3d',
    transformOrigin: direction > 0 ? 'left center' : 'right center',
    pointerEvents: 'none',
    zIndex: '3',
    visibility: 'hidden',
  })
  stage.append(leaf)
  created.push(leaf)
  /* From the book's larger side: scaled to width alone, a tall narrow book
     put the eye so close that a turning page ballooned toward it. */
  stage.style.perspective = `${Math.round(Math.max(stageRect.width, stageRect.height) * 2.4)}px`

  const faceBlock = (spec: GhostSpecBlock | null, back: boolean): HTMLElement => {
    const face = spec
      ? makeGhostBlock({ ...spec, left: 0 }, leaf)
      : (() => {
        const blank = document.createElement('div')
        Object.assign(blank.style, { position: 'absolute', left: '0', top: '0', width: `${leafWidth}px`, height: `${sheetHeight}px`, background: paper })
        leaf.append(blank)
        return blank
      })()
    face.style.backfaceVisibility = 'hidden'
    if (back) face.style.transform = 'rotateY(180deg)'
    /* Shading, played with the turn: the lifted part of the page darkens,
       the way light falls across a curving sheet. */
    const shade = document.createElement('div')
    Object.assign(shade.style, {
      position: 'absolute',
      inset: '0',
      pointerEvents: 'none',
      opacity: '0',
      /* Darkest at the page's outer edge, the part lifting off the book.
         Darkened at the binding instead, the shade faded out as the page
         landed and the spine read as going light at the end of a turn; the
         binding's shadow is the book's own spine layer, which never changes. */
      background: `linear-gradient(to ${(direction > 0) !== back ? 'right' : 'left'}, rgba(0,0,0,0) 40%, rgba(0,0,0,${night ? 0.5 : 0.22}))`,
    })
    face.append(shade)
    return shade
  }

  if (direction > 0) {
    /* The current left page stays; the live view behind it has moved on. */
    makeGhostBlock({ left: 0, width: sheetWidth, offset: docAtBlock(0, 0), window: windowForBlock(0) })
    const frontShade = faceBlock({ left: 0, width: sheetWidth, offset: docAtBlock(spine, 0), window: windowForBlock(spine) }, false)
    const backShade = faceBlock({ left: 0, width: sheetWidth, offset: docAtBlock(0, size), window: windowForBlock(0) }, true)
    return playBlock(leaf, frontShade, backShade)
  }
  makeGhostBlock({ left: spine, width: sheetWidth, offset: docAtBlock(spine, 0), window: windowForBlock(spine) })
  const frontShade = faceBlock({ left: 0, width: sheetWidth, offset: docAtBlock(0, 0), window: windowForBlock(0) }, false)
  const backShade = faceBlock({ left: 0, width: sheetWidth, offset: docAtBlock(spine, -size), window: windowForBlock(spine) }, true)
  return playBlock(leaf, frontShade, backShade)
}
