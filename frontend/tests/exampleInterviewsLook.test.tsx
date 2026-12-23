// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { untilDrawnBlock } from './helpers/untilDrawnBlock'
import { TabAiProblemBlock } from '@/components/kit/AIKit'
import InterviewPageBlock from '@/personal_extension/example-tabs/example-interviews/InterviewPageBlock'
import type { Interview, Theme } from '@/personal_extension/example-tabs/example-interviews/interviewsBlock'
import type { Study } from '@/personal_extension/example-tabs/example-interviews/studyBlock'
import { suggestPassagesOrch } from '@/personal_extension/example-tabs/example-interviews/suggestPassagesOrch'
import { readTranscript } from '@/personal_extension/example-tabs/example-interviews/transcriptBlock'

/** What the AI does with each question, by a word that is in it. */
const { answers, asked } = vi.hoisted(() => ({ answers: new Map<string, () => unknown>(), asked: [] as string[] }))
vi.mock('@/components/kit/AIKit', async original => ({
  ...await original<object>(),
  askTabAiShapeOrch: async (_ask: unknown, question: string) => {
    const word = ['apple', 'birch', 'cedar'].find(name => question.includes(name))!
    asked.push(word)
    return { value: { passages: [{ theme: 1, stance: 'says', quote: `The ${word} stands by the gate`, why: 'a tree' }] }, ...(answers.get(word)?.() as object | undefined) }
  },
}))

const fails = (problem: TabAiProblemBlock['problem'], message = 'no') => () => { throw new TabAiProblemBlock(message, problem) }
const themes = [{ id: 't1', title: 'Trees', tone: 'teal', about: '' }] as Theme[]
/** Three answers, each long enough to be a piece of its own. */
const body = ['apple', 'birch', 'cedar'].map((word, at) => `[${at + 1}:00] P1: The ${word} stands by the gate. ${'So it goes on. '.repeat(300)}`).join('\n')
const look = (only?: number[]) => suggestPassagesOrch({ body, turns: readTranscript(body), themes, passages: [], interview: 'p1', only })
const quotes = (looked: Awaited<ReturnType<typeof look>>) => looked.proposals.map(({ quote }) => quote.split(' ')[1])

beforeEach(() => { answers.clear(); asked.length = 0 })
afterEach(cleanup)

it('keeps the pieces that came back right, and names the one that did not', async () => {
  answers.set('birch', fails('shape'))
  const looked = await look()
  expect(quotes(looked)).toEqual(['apple', 'cedar'])
  expect(looked).toMatchObject({ unread: [1], of: 3 })
})

it('asks again only what it is told to', async () => {
  const looked = await look([1])
  expect(asked).toEqual(['birch'])
  expect(looked).toMatchObject({ unread: [], of: 3 })
  expect(quotes(looked)).toEqual(['birch'])
})

it('keeps what was read when the AI goes away, and asks no more', async () => {
  answers.set('birch', fails('none'))
  const looked = await look()
  expect(asked).toEqual(['apple', 'birch'])
  expect(quotes(looked)).toEqual(['apple'])
  expect(looked.unread).toEqual([1, 2])
})

it('fails with the reason when there is no AI at all', async () => {
  answers.set('apple', fails('none', 'No AI on this Mac.'))
  await expect(look()).rejects.toThrow('No AI on this Mac.')
})

it('says on the page how many parts could not be read, and tries those again', async () => {
  answers.set('birch', fails('shape'))
  const append = vi.fn(async (_row: { quote: string }) => undefined)
  const study = { themes, passages: [], save: { passages: { append } } } as unknown as Study
  render(<MemoryRouter><InterviewPageBlock study={study} person={{ id: 'p1', title: 'P1', who: '', group: '', path: 'p1.md', consent: 'given', body } as unknown as Interview} onWithdraw={() => undefined} /></MemoryRouter>)
  fireEvent.click(screen.getByRole('button', { name: 'Find what I missed' }))
  await untilDrawnBlock(() => screen.getByText('1 of 3 parts could not be read.'))
  expect(append).toHaveBeenCalledTimes(2)
  answers.clear()
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
  await untilDrawnBlock(() => expect(append).toHaveBeenCalledTimes(3))
  expect(append.mock.calls[2][0].quote).toBe('The birch stands by the gate')
  expect(asked).toEqual(['apple', 'birch', 'cedar', 'birch'])
  await untilDrawnBlock(() => expect(screen.queryByText(/could not be read/)).toBeNull())
})
