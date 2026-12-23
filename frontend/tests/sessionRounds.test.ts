import { beforeEach, describe, expect, it } from 'vitest'
import { ownWordsBlock, readRoundsBlock, topicNumbersInBlock } from '@/services/lego_blocks/units/sessionRoundsBlock'

// What a session showed the person and what they answered in its window, read from its
// transcript. Made-up transcripts only.

let clock = 0
const time = () => new Date(Date.UTC(2026, 11, 23, 9, 0, clock++)).toISOString()
const line = (value: object) => JSON.stringify({ timestamp: time(), ...value })
const human = (content: unknown, more = {}) => line({ type: 'user', origin: { kind: 'human' }, message: { content }, ...more })
const peer = (content: string) => line({ type: 'user', isMeta: true, origin: { kind: 'peer' }, message: { content } })
const says = (text: string) => line({ type: 'assistant', message: { content: [{ type: 'text', text }] } })
const shows = (id: string, files: string[], caption?: string) => line({ type: 'assistant', message: { content: [{ type: 'tool_use', id, name: 'SendUserFile', input: { files, caption } }] } })
const answered = (id: string, isError = false) => line({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: id, is_error: isError }] } })

beforeEach(() => { clock = 0 })

describe('reading a transcript', () => {
  it('makes one round of a turn, with its last words and the answer after it', () => {
    const { events, open } = readRoundsBlock([
      human('Draw it'), says('I will.'), shows('t1', ['/tmp/a.png'], 'First'), answered('t1'), shows('t2', ['/tmp/b.png', '/tmp/c.html']), answered('t2'), says('Two ways. The left one is calmer.'),
      human('The left one'), says('Done.'),
    ], null)
    expect(events).toEqual([
      { kind: 'round', round: expect.objectContaining({ key: 't1', says: 'Two ways. The left one is calmer.', captions: ['First'], paths: ['/tmp/a.png', '/tmp/b.png', '/tmp/c.html'] }) },
      { kind: 'answer', key: 't1', at: expect.any(String), text: 'The left one' },
    ])
    expect(open).toBeNull()
  })

  it('makes none of a turn that showed nothing, of a call that failed, or of a sub-agent', () => {
    const inside = JSON.stringify({ ...JSON.parse(shows('t9', ['/tmp/a.png'])), isSidechain: true })
    expect(readRoundsBlock([human('Hi'), says('Hello'), inside, shows('t1', ['/tmp/a.png']), answered('t1', true), says('It failed.'), human('Oh')], null).events).toEqual([])
  })

  it('waits past another session\'s message for the person\'s answer', () => {
    const first = readRoundsBlock([shows('t1', ['/tmp/a.png']), says('Look')], null)
    expect(first.open).toBe('t1')
    const second = readRoundsBlock([peer('Use the blue one'), says('Yes'), human('Not blue')], first.open)
    expect(second.events).toEqual([{ kind: 'answer', key: 't1', at: expect.any(String), text: 'Not blue' }])
  })

  it('leaves out an answer that is not only their own words, and takes no later one for it', () => {
    for (const other of ['<pasted_content id="1">x</pasted_content> do it', '/compact', '!ls', '[spawned-by: a] Read the brief', '<command-name>/clear</command-name>']) {
      const { events } = readRoundsBlock([shows('t1', ['/tmp/a.png']), says('Look'), human(other), says('Ok'), human('And the next thing')], null)
      expect(events.slice(1)).toEqual([expect.objectContaining({ kind: 'answer', text: null })])
    }
    expect(ownWordsBlock([{ type: 'text', text: 'Yes' }, { type: 'image' }, { type: 'text', text: '<system-reminder>x</system-reminder>' }])).toBe('Yes')
  })

  it('reads topic numbers and nothing that only looks like one', () => {
    expect(topicNumbersInBlock(['Topic #193, and #7.', 'https://x.test/a#5 a&#39;s page/#8 #12ab'])).toEqual([193, 7])
  })
})
