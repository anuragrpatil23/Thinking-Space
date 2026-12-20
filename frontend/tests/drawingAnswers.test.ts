// @vitest-environment jsdom
// kit.answers: the order it asks in, what it says with nothing to ask, and the recorded answers' container.
import { gzipSync } from 'node:zlib'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createDrawingAnswersBlock, drawingAnswerKeyBlock, DrawingNoAnswerError, packDrawingAnswersBlock, readDrawingAnswersBlock } from '../src/services/lego_blocks/units/drawingAnswersBlock'

const bytes = (n: number) => Uint8Array.from({ length: n }, (_, i) => i % 251).buffer
const recordedInPage = (answers: { input: unknown; answer: unknown }[]) => {
  const raw = packDrawingAnswersBlock({ source: 'http://127.0.0.1:8130', date: '2026-12-18' }, answers)
  document.body.innerHTML = `<script type="application/octet-stream" data-drawing-answers>${gzipSync(raw).toString('base64')}</script>`
}
afterEach(() => { document.body.innerHTML = '' })

describe('kit.answers', () => {
  it('keys an input the same whatever order its fields came in', () => {
    expect(drawingAnswerKeyBlock({ b: '', a: 'What is 4 + 3?' })).toBe(drawingAnswerKeyBlock({ a: 'What is 4 + 3?', b: '' }))
  })

  it('packs bytes and plain data and reads them back as they were', () => {
    const raw = packDrawingAnswersBlock({ source: 's', lost: 'nothing' }, [{ input: 'x', answer: bytes(10) }, { input: { a: 1 }, answer: { tokens: ['a'] } }])
    const back = readDrawingAnswersBlock(raw)
    expect(back.about).toEqual({ source: 's', lost: 'nothing' })
    expect(new Uint8Array(back.answers.get('"x"')!.answer as ArrayBuffer)).toEqual(new Uint8Array(bytes(10)))
    expect(back.answers.get(drawingAnswerKeyBlock({ a: 1 }))!.answer).toEqual({ tokens: ['a'] })
  })

  it('asks the model in the page first, then a running server, and says which', async () => {
    const server = { url: 'http://127.0.0.1:1', command: 'run.sh', ready: async () => true, ask: vi.fn(async () => 'from server') }
    const withModel = createDrawingAnswersBlock({ model: { ready: async () => true, ask: async () => 'from page' }, server, line: false })
    expect(await withModel.ask('q')).toMatchObject({ answer: 'from page', from: 'page' })
    const noModel = createDrawingAnswersBlock({ model: { ready: async () => false, ask: async () => 'x' }, server, line: false })
    expect(await noModel.ask('q')).toMatchObject({ answer: 'from server', from: 'server', about: { source: 'http://127.0.0.1:1' } })
  })

  it('falls back to the recorded answers when the server goes away, and says so', async () => {
    recordedInPage([{ input: 'q', answer: { n: 1 } }])
    let up = true
    const told: unknown[] = []
    const a = createDrawingAnswersBlock({ server: { url: 'u', command: 'run.sh', ready: async () => up, ask: async () => { up = false; throw new Error('refused') } }, line: false })
    a.on((l) => told.push(l))
    const got = await a.ask('q')
    expect(got).toMatchObject({ answer: { n: 1 }, from: 'recorded', about: { source: 'http://127.0.0.1:8130' } })
    expect(told).toEqual([null, 'server', null])
  })

  it('never makes an answer up: with nothing live it names the command and offers what is recorded', async () => {
    recordedInPage([{ input: { a: 'What is 4 + 3?', b: '' }, answer: {} }])
    const a = createDrawingAnswersBlock({ server: { url: 'u', command: 'interp/app/run.sh', ready: async () => false, ask: async () => 'x' } })
    const e = await a.ask({ a: 'What is 5 + 5?', b: '' }).catch((x) => x)
    expect(e).toBeInstanceOf(DrawingNoAnswerError)
    expect(e.message).toBe('This needs the model running (interp/app/run.sh). Recorded, and shown without it: "What is 4 + 3?".')
    expect(e.recorded).toEqual([{ a: 'What is 4 + 3?', b: '' }])
    expect(document.querySelector('.kit-answers-line')!.textContent).toContain('Live needs the model running: interp/app/run.sh')
  })

  it('places its line by stylesheet the page can override, never by inline style', async () => {
    const a = createDrawingAnswersBlock({ server: { url: 'http://127.0.0.1:8130/', command: 'run.sh', ready: async () => false, ask: async () => 'x' } })
    await a.ask('q').catch(() => undefined)
    const line = document.querySelector<HTMLElement>('.kit-answers-line')!
    expect(line.getAttribute('style')).toBeNull()
    expect(line.querySelector('button')!.getAttribute('style')).toBeNull()
    const sheet = document.getElementById('kit-answers-style')!
    expect(document.head.firstElementChild).toBe(sheet)
    expect(sheet.textContent).toMatch(/^:where\(body>\.kit-answers-line\)/)
    // so check can say once that the kit asked, instead of listing it as the page's request
    expect((globalThis as { __drawingLiveSources?: string[] }).__drawingLiveSources).toContain('http://127.0.0.1:8130/')
  })

  it('looks for the server when the page opens and when the reader comes back, with no timer', async () => {
    const ready = vi.fn(async () => false)
    const timers = vi.spyOn(globalThis, 'setInterval')
    const a = createDrawingAnswersBlock({ server: { url: 'u', command: 'c', ready, ask: async () => 'x' }, line: false })
    await a.look()
    const n = ready.mock.calls.length
    document.dispatchEvent(new Event('visibilitychange'))
    await Promise.resolve()
    expect(ready.mock.calls.length).toBe(n + 1)
    expect(timers).not.toHaveBeenCalled()
  })
})
