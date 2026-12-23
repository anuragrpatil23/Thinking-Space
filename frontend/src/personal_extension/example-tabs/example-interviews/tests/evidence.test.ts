import { describe, expect, it } from 'vitest'
import { claimFor, noticesOf, overclaimOf, quotedIn, sentencesOf, standingOf } from '../evidenceBlock'
import type { Claim, Interview, Passage, Theme } from '../interviewsBlock'
import { newProposals, piecesOf, readProposals } from '../suggestPassagesOrch'
import { readTranscript } from '../transcriptBlock'

const person = (id: string, body = '', consent: Interview['consent'] = 'given') => ({ id, title: id.toUpperCase(), body, consent }) as Interview
const passage = (interview: string, theme: string, more: Partial<Passage> = {}) => ({ id: `${interview}${theme}${more.quote ?? ''}`, interview, theme, quote: 'x', near: 0, stance: 'says', state: 'agreed', why: '', ...more }) as Passage
const claim = (sentence: string, theme: string) => ({ id: sentence, chapter: 'c', sentence, theme }) as Claim
const standing = (says: number, of: number) => ({ passages: [], says: Array.from({ length: says }, (_, at) => String(at)), opposite: [], of })

describe('reading a transcript', () => {
  it('reads times and names on the line, and keeps every place true to the note', () => {
    const body = '[08:12] Interviewer: How does it begin?\n[08:20] P07: I come in early.\nThen I read.\n\n[10:47] Interviewer: And then?\n[10:50] P07: Then: nothing.'
    const turns = readTranscript(body)
    expect(turns.map(turn => [turn.at, turn.asks])).toEqual([['08:12', true], ['08:20', false], ['10:47', true], ['10:50', false]])
    for (const turn of turns) expect(body.slice(turn.start, turn.start + turn.text.length)).toBe(turn.text)
    expect(turns[1].text).toBe('I come in early.\nThen I read.')
  })
  it('reads what Otter exports', () => {
    const body = 'Speaker 1  0:03\nHow did it start?\n\nSpeaker 2  0:09\nBadly. It was raining.'
    expect(readTranscript(body).map(turn => [turn.at, turn.speaker, turn.asks, turn.text])).toEqual([['0:03', 'Speaker 1', true, 'How did it start?'], ['0:09', 'Speaker 2', false, 'Badly. It was raining.']])
  })
  it('reads subtitles', () => {
    const body = 'WEBVTT\n\n1\n00:00:03.000 --> 00:00:05.000\nInterviewer: Why?\n\n2\n00:00:06.000 --> 00:00:09.000\nMina: Because.'
    const turns = readTranscript(body)
    expect(turns.map(turn => [turn.at, turn.text])).toEqual([['00:03', 'Why?'], ['00:06', 'Because.']])
    for (const turn of turns) expect(body.slice(turn.start, turn.start + turn.text.length)).toBe(turn.text)
  })
  it('takes plain text as one voice', () => {
    expect(readTranscript('Just some words.')).toMatchObject([{ asks: false, text: 'Just some words.' }])
    expect(readTranscript('')).toEqual([])
  })
})

describe('who stands behind a theme', () => {
  const people = [person('a'), person('b'), person('c'), person('d', '', 'out')]
  it('counts people, not passages, and leaves out who is out, proposed or declined', () => {
    const found = standingOf('t', [passage('a', 't'), passage('a', 't', { quote: 'y' }), passage('b', 't', { stance: 'opposite' }), passage('c', 't', { state: 'proposed' }), passage('d', 't')], people)
    expect([found.says, found.opposite, found.passages.length, found.of]).toEqual([['a'], ['b'], 3, 3])
  })
  it('counts someone who says both as saying it', () => {
    const found = standingOf('t', [passage('a', 't'), passage('a', 't', { quote: 'y', stance: 'opposite' })], people)
    expect([found.says, found.opposite]).toEqual([['a'], []])
  })
})

describe('a chapter against its evidence', () => {
  it('splits into sentences, leaving headings, quotations and abbreviations whole', () => {
    expect(sentencesOf('# Title\n\nOne thing. Another\nthing! She said “go away.” Then Mr. smith left.\n\nLast').map(sentence => sentence.text)).toEqual(['One thing.', 'Another thing!', 'She said “go away.”', 'Then Mr. smith left.', 'Last'])
  })
  it('says when a word claims more than the people do, and what would be true', () => {
    expect(overclaimOf('Almost all said so.', standing(13, 24))).toEqual({ word: 'Almost all', truer: 'About half' })
    expect(overclaimOf('Most said so.', standing(1, 24))).toEqual({ word: 'Most', truer: 'One' })
    expect(overclaimOf('All of them agreed.', standing(23, 24))?.truer).toBe('Almost all')
    expect(overclaimOf('Most said so.', standing(18, 24))).toBeNull()
    expect(overclaimOf('Many said so.', standing(15, 24))).toBeNull()
    expect(overclaimOf('The handover fails.', standing(1, 24))).toBeNull()
    expect(overclaimOf('Most said so.', standing(0, 0))).toBeNull()
  })
  it('keeps a sentence with its theme when it is reworded, not when it is another sentence', () => {
    const claims = [claim('Almost all said that days off were spent recovering.', 'sleep')]
    expect(claimFor('About half said that days off were spent recovering.', 'c', claims)?.theme).toBe('sleep')
    expect(claimFor('The rota is on the wall.', 'c', claims)).toBeNull()
    expect(claimFor('Almost all said that days off were spent recovering.', 'other', claims)).toBeNull()
  })
  it('finds whose words are quoted, whatever the quotation marks', () => {
    const people = [person('a', '[1:00] A: I water it, like a plant.'), person('b', '[1:00] B: Nothing.')]
    expect(quotedIn('She kept it and would “water it like a plant”.', people).map(entry => entry.id)).toEqual(['a'])
    expect(quotedIn('She said “like it”.', people)).toEqual([])
  })
  it('lists what is worth a second look', () => {
    const people = [person('a', 'x: I water it, like a plant.', 'withdrawn'), person('b'), person('c'), person('d')]
    const notices = noticesOf({
      people, themes: [{ id: 't', title: 'T' } as Theme], chapters: [{ id: 'c', body: 'Most said so. One would “water it, like a plant”.' }], claims: [claim('Most said so.', 't')],
      passages: [passage('a', 't'), passage('b', 't', { stance: 'opposite' }), passage('c', 't', { stance: 'opposite' })],
    })
    expect(notices.map(notice => notice.kind)).toEqual(['withdrawn', 'overclaim', 'unheard'])
    expect(notices[0]).toMatchObject({ themes: 1, sentences: 1 })
  })
})

describe('what the AI proposes', () => {
  const themes = [{ id: 't1', title: 'One' }, { id: 't2', title: 'Two' }] as Theme[]
  const body = '[1:00] Interviewer: Do you sleep badly on your days off?\n[1:05] P1: I put the milk in the cupboard. It’s always like that.'
  const turns = readTranscript(body)
  const propose = (theme: number, quote: string, stance: 'says' | 'opposite' = 'says') => ({ theme, quote, stance, why: 'tired' })
  it('takes only words that are in an answer, as the transcript has them', () => {
    const passages = [propose(2, 'i put the milk in the cupboard'), propose(1, "It's always like that.", 'opposite'), propose(1, 'I never sleep any more at all'), propose(1, 'Do you sleep badly on your days off?'), propose(9, 'I put the milk in the cupboard')]
    const found = readProposals(passages, turns, themes)
    expect(found.map(entry => [entry.theme, entry.quote, entry.stance])).toEqual([['t2', 'I put the milk in the cupboard', 'says'], ['t1', 'It’s always like that.', 'opposite']])
    for (const entry of found) expect(body.slice(entry.near, entry.near + entry.quote.length)).toBe(entry.quote)
  })
  it('does not propose again what was marked or turned down', () => {
    const found = readProposals([propose(2, 'I put the milk in the cupboard')], turns, themes)
    expect(newProposals(found, [passage('p', 't2', { quote: 'the milk in the cupboard', state: 'declined', near: 80 })], body)).toEqual([])
    expect(newProposals([...found, ...found], [], body)).toHaveLength(1)
  })
  it('cuts a long transcript between turns and loses none', () => {
    const many = Array.from({ length: 9 }, (_, at) => ({ at: '', speaker: 'P', asks: false, text: 'x'.repeat(40), start: at * 41 }))
    const pieces = piecesOf(many, 100)
    expect(pieces.flat()).toEqual(many)
    expect(pieces.every(piece => piece.length <= 2)).toBe(true)
  })
})
