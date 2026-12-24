// The colours of a model diagram: the theme's tokens, read from CSS as sRGB numbers and given to the GPU linear.
import type * as ThreeNS from 'three'
import type { ModelDiagramThreeBlock } from './modelDiagramObjectsBlock'
import type { ModelDiagramColBlock } from './modelDiagramSceneBlock'

type Col = ModelDiagramColBlock

/** The theme tokens a model diagram is coloured with, as CSS custom properties (`--bg`, `--c1` ...). */
export const MODEL_DIAGRAM_TOKENS_BLOCK = ['bg','fg', 'muted', 'tile', 'slab', 'bar', 'neuron', 'rule', 'ex', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8']
const TOKENS = MODEL_DIAGRAM_TOKENS_BLOCK

export type ModelDiagramColoursBlock = ReturnType<typeof createModelDiagramColoursBlock>

export function createModelDiagramColoursBlock(THREE: ModelDiagramThreeBlock) {
  const css: Record<string, string> = {}
  const K: Record<string, ThreeNS.Color> = {}
  const readTokens = (tokenRoot: HTMLElement) => {
    // Read each token as the browser resolves it (a token may point at the host app's own colours), through one probe element.
    const probe = document.createElement('span')
    probe.style.display = 'none'; tokenRoot.appendChild(probe)
    for (const n of TOKENS) {
      probe.style.color = ''; probe.style.color = `var(--${n})`
      const got = getComputedStyle(probe).color
      const m = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/.exec(got)
      const rgb = m ? [Math.round(+m[1]), Math.round(+m[2]), Math.round(+m[3])] : [136, 136, 136]
      css[n] = `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`
      // the numbers as they are: a newer three.js would turn a colour given as text linear on its own
      K[n] = (K[n] ?? new THREE.Color()).setRGB(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255)
    }
    probe.remove()
  }
  const tmpCol = new THREE.Color()
  // A colour as the theme means it (sRGB, mixed the way CSS would mix it)...
  const srgb = (c: Col, into = tmpCol) => {
    if (typeof c === 'string') return into.copy(K[c] ?? K.fg)
    into.copy(K[c[0] as string] ?? K.fg)
    for (let k = 1; k + 1 < c.length; k += 2) into.lerp(K[c[k] as string] ?? K.fg, c[k + 1] as number)
    return into
  }
  // ...and as the GPU takes it: linear, written back as sRGB on the way out.
  const colour = (c: Col, into = tmpCol) => srgb(c, into).convertSRGBToLinear()

  return { css, K, readTokens, srgb, colour }
}
