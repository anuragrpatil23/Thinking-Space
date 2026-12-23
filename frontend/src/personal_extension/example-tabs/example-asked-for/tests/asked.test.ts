import { describe, expect, it } from 'vitest'
import exampleFiles from '../exampleFilesBlock'
import type { Person, Request, Voice } from '../askedBlock'
import { issuesToVoices, labelIn, ownWords, repoOf, senderOf, shippedBy, type GithubIssue, type GithubRelease, wordsForLabel } from '../arrivingBlock'
import { askersOf, asksFor, monthsOf, nearest, replyFor, shippedOf, toFile, underneathOf } from '../tellingBlock'

const TODAY = '2026-12-22'
const files = exampleFiles(TODAY)
const notes = <T>(folder: string) => files.flatMap(file => ('fields' in file && file.path.startsWith(folder) ? [{ ...file.fields, body: file.body ?? '' } as T] : []))
const requests = notes<Request>('requests/')
const people = notes<Person>('people/')
const voices = files.flatMap(file => ('columns' in file ? file.rows.map((row, at) => ({ id: String(at), ...Object.fromEntries(file.columns.map((name, cell) => [name, row[cell]])) }) as unknown as Voice) : []))

describe('the made-up company', () => {
  it('shipped the export yesterday: nine asked, two know, and whoever left over it comes first', () => {
    const [shipped] = shippedOf(requests, voices, people)
    expect(shipped.request.id).toBe('csv-export')
    expect(shipped.told.map(voice => voice.person).sort()).toEqual(['joel', 'mara'])
    expect(shipped.waiting.map(voice => voice.person)).toEqual(['hanne', 'tomas', 'priyanka', 'owen', 'sofia', 'ben', 'lucia'])
  })
  it('has forty-one asks, each from somebody it knows, in words that hold the marked part', () => {
    const counted = voices.filter(voice => voice.request)
    expect(counted).toHaveLength(41)
    for (const voice of counted) {
      expect(people.some(person => person.id === voice.person), voice.quote).toBe(true)
      expect(voice.quote.includes(voice.part), voice.part).toBe(true)
    }
    expect(underneathOf(requests.find(entry => entry.id === 'waitlist')!, voices)).toBe('5 of 8 describe no-shows')
    expect(underneathOf(requests.find(entry => entry.id === 'freeze')!, voices)).toBe('5 of 6 describe someone about to cancel')
  })
  it('guesses the two that belong somewhere, and says nothing about the one that is new', () => {
    expect(toFile(voices).map(voice => nearest(voice.quote, requests, voices)?.id ?? null)).toEqual(['waitlist', 'family-account', null])
  })
})

describe('counting', () => {
  it('counts a person once, by the first time they asked', () => {
    expect(asksFor('family-account', voices)).toHaveLength(7)
    const askers = askersOf('family-account', voices)
    expect(askers).toHaveLength(6)
    expect(askers.find(voice => voice.person === 'ruth')?.quote).toContain('four logins')
  })
  it('gives twelve months that end with this one', () => {
    const months = monthsOf([{ day: '2026-01-31' }, { day: '2025-12-31' }, { day: '2026-12-01' }] as Voice[], TODAY)
    expect(months).toHaveLength(12)
    expect([months[0], months[11]]).toEqual([{ month: '2026-01', count: 1 }, { month: '2026-12', count: 1 }])
  })
})

describe('a reply nobody has written yet', () => {
  it('says only what is known: when, how, their words, and the day it shipped', () => {
    const text = replyFor({ quote: 'Can people queue?', day: '2026-11-06', source: 'mail', reply: '' } as Voice, 'Mara Lind', { title: 'A waitlist', shipped: '2026-12-21' } as Request)
    expect(text).toContain('Hi Mara,')
    expect(text).toContain('“Can people queue?”')
    expect(text).toMatch(/A waitlist went live on .*21/)
  })
  it('is the kept one once there is one', () => {
    expect(replyFor({ reply: 'Mine' } as Voice, 'Mara', {} as Request)).toBe('Mine')
  })
})

describe('what comes in', () => {
  const issue = (number: number, extra: Partial<GithubIssue> = {}): GithubIssue => ({ number, title: `Issue ${number}`, body: null, created_at: '2026-12-01T10:00:00Z', user: { login: 'someone' }, ...extra })
  it('leaves out pull requests, bots and what is already in', () => {
    const found = issuesToVoices([issue(1), issue(2, { pull_request: {} }), issue(3, { user: { login: 'bot', type: 'Bot' } }), issue(4)], [{ source: 'issue', ref: '4' } as Voice])
    expect(found.map(voice => voice.ref)).toEqual(['1'])
  })
  const release = (body: string, extra: Partial<GithubRelease> = {}): GithubRelease => ({ name: 'Version 5', tag_name: 'v5', body, published_at: '2026-12-20T10:00:00Z', draft: false, prerelease: false, ...extra })
  const asked = [{ id: 'a', source: 'issue', ref: '41', request: 'waitlist', day: '2026-10-01' }] as Voice[]
  const open = [{ id: 'waitlist', state: 'building' }] as Request[]
  it('ships a request when a release names its issue, and not otherwise', () => {
    expect(shippedBy([release('Fixes #41, at last')], open, asked)).toEqual([{ id: 'waitlist', shipped: '2026-12-20', link: 'Version 5' }])
    expect(shippedBy([release('Fixes #4 and #41000'), release('See other/repo#41')], open, asked)).toEqual([])
    expect(shippedBy([release('#41', { draft: true }), release('#41', { prerelease: true })], open, asked)).toEqual([])
    expect(shippedBy([release('#41', { published_at: '2026-09-01T10:00:00Z' })], open, asked)).toEqual([])
    expect(shippedBy([release('#41')], [{ id: 'waitlist', state: 'shipped' }] as Request[], asked)).toEqual([])
  })
  it('keeps what the person wrote and drops the mail under it', () => {
    expect(ownWords('Can I export?\n\nThanks\n-- \nMara\nNorthwall')).toBe('Can I export?\n\nThanks')
    expect(ownWords('Yes please.\r\n\r\nOn Mon, 3 Mar 2026, Sam wrote:\r\n> What do you need?')).toBe('Yes please.')
  })
  it('reads a sender and a repository however they are written', () => {
    expect(senderOf('"Mara Lind" <Mara@Northwall.example>')).toEqual({ name: 'Mara Lind', address: 'mara@northwall.example' })
    expect(senderOf('mara@northwall.example')).toEqual({ name: 'mara', address: 'mara@northwall.example' })
    expect(repoOf('https://github.com/one/two.git')).toBe('one/two')
    expect(repoOf('one/two')).toBe('one/two')
    expect(repoOf('two')).toBeNull()
  })
})

describe('which mail', () => {
  it('reads a label back out of the words kept for it, and leaves other words alone', () => {
    expect(labelIn(wordsForLabel('Asked for/2026'))).toBe('Asked for/2026')
    expect(labelIn('label:asked')).toBe('asked')
    expect(labelIn('label:asked from:mara')).toBe('')
  })
})
