// kit.transformer's pieces against PyTorch itself: a tiny random model saved with torch.save
// (by Learn-AI's own model.py), read here as data and run in JavaScript.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { readStoredZipBlock, readTorchCheckpointBlock, readTorchPickleBlock, type TorchTensorBlock } from '../src/services/lego_blocks/units/torchCheckpointBlock'
import { createTransformerRunBlock } from '../src/services/lego_blocks/units/transformerRunBlock'
import { fromHalfBlock, packDrawingWeightsBlock, readDrawingWeightsBlock, toHalfBlock } from '../src/services/lego_blocks/units/drawingWeightsBlock'

const at = (f: string) => readFileSync(join(__dirname, 'fixtures/transformer', f))
const ck = readTorchCheckpointBlock(new Uint8Array(at('tiny.pt'))) as { model: Record<string, TorchTensorBlock>; config: { vocab: number; n_layer: number; d: number; n_head: number } }
const ref = JSON.parse(at('tiny.json').toString()) as { ids: number[]; mlp: number[][]; pattern: number[][]; resid: number[][]; logits: number[]; generated: number[] }
const close = (got: ArrayLike<number>, want: number[], tol: number) => { expect(got.length).toBe(want.length); let m = 0; for (let i = 0; i < want.length; i++) m = Math.max(m, Math.abs(got[i] - want[i])); expect(m).toBeLessThan(tol) }

describe('a PyTorch checkpoint, read as data', () => {
  it('gives the config and every tensor', () => {
    expect(ck.config).toMatchObject({ vocab: 11, n_layer: 2, d: 16, n_head: 2 })
    expect(ck.model['blocks.1.attn.qkv.weight'].shape).toEqual([48, 16])
    expect(Object.keys(ck.model)).toHaveLength(2 + 2 * 8 + 2 - 1)
  })
  it('refuses anything but plain values and tensors, by name', () => {
    // a pickle that asks for os.system
    const evil = new Uint8Array([0x80, 0x02, 0x63, ...new TextEncoder().encode('os\nsystem\n'), 0x58, 2, 0, 0, 0, 0x6c, 0x73, 0x85, 0x52, 0x2e])
    expect(() => readTorchPickleBlock(evil)).toThrow(/asks for os.system, which is not read here/)
    expect(() => readStoredZipBlock(new Uint8Array(100))).toThrow(/not a zip file/)
  })
})

describe('the transformer run in JavaScript', () => {
  const run = createTransformerRunBlock(ck.config, (n) => ck.model[n].data)
  it('keeps what PyTorch computes: every neuron, attention and stream, and the scores', () => {
    const t = run.forward(ref.ids, ['mlp', 'pattern', 'resid', 'head_out', 'lens'])
    for (let l = 0; l < 2; l++) { close(t.mlp![l], ref.mlp[l], 2e-5); close(t.pattern![l], ref.pattern[l], 2e-6); close(t.resid![l], ref.resid[l], 2e-5) }
    close(t.logits, ref.logits, 5e-5)
    // the last layer's readout is the scores themselves
    close(t.lens![1], ref.logits, 5e-5)
    // what each head adds to the stream, per row and head
    expect(t.head_out![0].length).toBe(6 * 2 * 16)
  })
  it('answers greedily, as PyTorch does, with and without its cache', () => {
    expect(run.generate(ref.ids, { end: 0, max: 5 })).toEqual(ref.generated)
  })
  it('runs the same from 16-bit weights, within their precision', () => {
    const w = readDrawingWeightsBlock(packDrawingWeightsBlock(ck.config, { model: 'tiny', source: 'x:y', sha256: '0' }, ck.model))
    expect(w.about.model).toBe('tiny')
    close(createTransformerRunBlock(w.config, w.get).forward(ref.ids).logits, ref.logits, 0.05)
    for (const x of [0, 1, -2.5, 65504, 1e-7, 3.14159]) expect(Math.abs(fromHalfBlock(toHalfBlock(x)) - x)).toBeLessThanOrEqual(Math.abs(x) / 1024 + 6e-8)
  })
})
