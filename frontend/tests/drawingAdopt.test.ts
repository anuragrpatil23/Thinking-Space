// @vitest-environment node
// thinkspc drawing adopt, its pure half; and check's --cover plan.
import { describe, expect, it } from 'vitest'
import { drawingRecoverScriptsBlock, drawingRuntimeAddressesBlock } from '@/services/lego_blocks/units/drawingAdoptBlock'
import { drawingCoverPlanBlock } from '@/services/lego_blocks/units/drawingCheckBlock'
import { packDrawingBlock } from '@/services/lego_blocks/units/drawingPackBlock'

describe('what a finished page loads', () => {
  it('finds addresses its code may fetch, not imports or namespace names', () => {
    const html = `<script type="module">import * as T from 'three'; import x from "https://esm.sh/x@1.0.0"; fetch('https://files.example.org/a.pdb')</script>
<script>const ns = 'http://www.w3.org/2000/svg'; load("https://3dmol.org/b.js")</script><script type="application/json">{"u":"https://no.example/"}</script>`
    expect(drawingRuntimeAddressesBlock(html)).toEqual(['https://files.example.org/a.pdb', 'https://3dmol.org/b.js'])
  })

  it('build lists every address it leaves outside, which adopt refuses on', async () => {
    const got = await packDrawingBlock({
      html: '<script src="https://3Dmol.org/build/3Dmol-min.js"></script><script src="gone.js"></script><img src="pic.png">',
      readLocal: async () => null,
      readPackage: async () => { throw new Error('none') },
    })
    expect(got.outside).toEqual(['https://3Dmol.org/build/3Dmol-min.js', 'gone.js', 'pic.png'])
  })
})

describe('files a source lost, read back from the page built from it', () => {
  const source = '<script type="importmap">{}</script><script src="three.min.js"></script><script src="Orbit.js" defer></script><script>start()</script>'
  it('takes each from its place, deferred ones from the end', () => {
    const built = '<script>window.__DATA__={};</script><script>\nvar THREE=1\n</script><script>start()</script><script>\nvar Orbit=2\n</script>'
    expect([...drawingRecoverScriptsBlock(source, built)]).toEqual([['three.min.js', 'var THREE=1'], ['Orbit.js', 'var Orbit=2']])
  })
  it('refuses when the two pages do not line up', () => {
    expect(() => drawingRecoverScriptsBlock(source, '<script>var THREE=1</script>')).toThrow(/cannot be told/)
    expect(() => drawingRecoverScriptsBlock(source, '<script>a</script><script>other()</script><script>b</script>')).toThrow(/not the one in the same place/)
    expect(() => drawingRecoverScriptsBlock(source, '<script src="three.min.js"></script><script>start()</script><script>b</script>')).toThrow(/does not hold a copy/)
  })
})

describe('check --cover', () => {
  it('reads steps, times and presses, in order', () => {
    expect(drawingCoverPlanBlock('16')).toEqual([{ kind: 'step', step: '16' }])
    expect(drawingCoverPlanBlock('Assembly')).toEqual([{ kind: 'step', step: 'Assembly' }])
    expect(drawingCoverPlanBlock('3 seconds on')).toEqual([{ kind: 'wait', ms: 3000 }])
    expect(drawingCoverPlanBlock('press Next step x15, 1.5s')).toEqual([{ kind: 'press', label: 'Next step', times: 15 }, { kind: 'wait', ms: 1500 }])
  })
})
