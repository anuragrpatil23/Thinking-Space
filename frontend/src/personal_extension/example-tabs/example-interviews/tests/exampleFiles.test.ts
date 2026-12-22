import { describe, expect, it } from 'vitest'
import exampleFiles from '../exampleFilesBlock'
import { claimFor, noticesOf, sentencesOf, standingOf } from '../evidenceBlock'
import type { Claim, Interview, Passage, Theme } from '../interviewsBlock'
import { readTranscript } from '../transcriptBlock'

// The made-up study must show what it is there to show.
const files = exampleFiles('2026-12-22')
const notes = (folder: string) => files.flatMap(file => ('fields' in file && file.path.startsWith(folder) ? [{ ...file.fields, body: file.body ?? '' }] : []))
const rows = <T>(path: string) => files.flatMap(file => ('columns' in file && file.path === path ? file.rows.map((row, at) => ({ id: String(at), ...Object.fromEntries(file.columns.map((name, cell) => [name, row[cell]])) }) as T) : []))
const people = notes('interviews/') as unknown as Interview[]
const themes = notes('themes/') as unknown as Theme[]
const passages = rows<Passage>('passages.csv')
const claims = rows<Claim>('claims.csv')
const [chapter] = notes('chapters/') as unknown as Array<{ id: string; body: string }>

describe('the made-up study', () => {
  it('has every passage in an answer of its own transcript', () => {
    for (const passage of passages) {
      const person = people.find(entry => entry.id === passage.interview)!
      expect(person.body.slice(passage.near!, passage.near! + passage.quote.length), passage.quote).toBe(passage.quote)
      expect(passage.quote.length).toBeGreaterThan(10)
      expect(readTranscript(person.body).some(turn => !turn.asks && turn.text.includes(passage.quote)), passage.quote).toBe(true)
    }
  })
  it('has a theme behind every sentence that needs one, and the three things to find', () => {
    expect(claims.every(claim => sentencesOf(chapter.body).some(sentence => claimFor(sentence.text, chapter.id, [claim])))).toBe(true)
    const notices = noticesOf({ people, themes, passages, chapters: [chapter], claims })
    expect(notices.map(notice => (notice.kind === 'unheard' ? `${notice.kind} ${notice.theme.id}` : notice.kind)).sort()).toEqual(['overclaim', 'unheard handover', 'unheard rota', 'withdrawn'])
    expect(notices.find(notice => notice.kind === 'withdrawn')).toMatchObject({ themes: 3, sentences: 1 })
    expect(standingOf('sleep', passages, people).says.length / 24).toBeGreaterThan(0.42)
  })
})
