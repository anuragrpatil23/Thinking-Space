import { beforeEach, describe, expect, it, vi } from 'vitest'

const site = vi.hoisted(() => ({ saved: false, status: 200, body: '[]', asked: [] as Array<{ with: 'key' | 'nothing'; headers?: Record<string, string> }> }))
vi.mock('@/services/orchestrators/tabServicesOrch', () => {
  const answer = () => ({ status: site.status, body: site.body, ok: site.status >= 200 && site.status < 300 })
  return {
    readTabSecretStatusOrch: async () => ({ saved: site.saved, hint: '', host: '' }),
    fetchTabWebTextOrch: async () => { site.asked.push({ with: 'nothing' }); return answer() },
    requestWithTabSecretOrch: async (_tab: string, _name: string, request: { headers?: Record<string, string> }) => { site.asked.push({ with: 'key', headers: request.headers }); return answer() },
  }
})

import { readTabSiteOrch } from '@/services/orchestrators/tabSiteOrch'
import { SyncAwayError, SyncNeedsYouError, SyncNotCoveredError } from '@/services/orchestrators/syncEngineOrch'

const URL_ = 'https://api.example.com/things'
const open = { tab: 'made-up', site: 'Example', url: URL_ }
const keyed = { ...open, key: 'example-key' }
const answers = (status: number, body = '') => { site.status = status; site.body = body }
const said = (ask: Promise<unknown>) => ask.then(() => { throw new Error('it answered') }, (error: Error) => error)

beforeEach(() => { site.saved = false; site.asked = []; answers(200, '[{"id":1}]') })

describe('reading a site', () => {
  it('gives the data, with the key when one is saved and without it when not', async () => {
    expect(await readTabSiteOrch<Array<{ id: number }>>(keyed)).toEqual([{ id: 1 }])
    site.saved = true
    await readTabSiteOrch({ ...keyed, headers: { Accept: 'application/json' } })
    expect(site.asked).toEqual([{ with: 'nothing' }, { with: 'key', headers: { Authorization: 'Bearer {{secret}}', Accept: 'application/json' } }])
  })
  it('lets the tab say how the key is sent, and gives plain text when asked', async () => {
    site.saved = true
    answers(200, 'day,rain\n')
    expect(await readTabSiteOrch({ ...keyed, headers: { 'X-Key': '{{secret}}' }, as: 'text' })).toBe('day,rain\n')
    expect(site.asked[0].headers).toEqual({ 'X-Key': '{{secret}}' })
  })
  it('asks the person for a key when it is refused or missing', async () => {
    answers(401)
    expect(await said(readTabSiteOrch(keyed))).toMatchObject({ message: 'Example wants a key. Add it in Settings, Accounts.' })
    site.saved = true
    const refused = await said(readTabSiteOrch(keyed))
    expect(refused).toBeInstanceOf(SyncNeedsYouError)
    expect(refused.message).toBe('Example refused the key. Put in a new one in Settings, Accounts.')
  })
  it('waits when the site asks to be left alone, however it says so', async () => {
    answers(429)
    expect(await said(readTabSiteOrch(open))).toBeInstanceOf(SyncAwayError)
    answers(403, '{"message":"API rate limit exceeded for this address."}')
    expect(await said(readTabSiteOrch(keyed))).toBeInstanceOf(SyncAwayError)
  })
  it('tells a refusal from a limit', async () => {
    answers(403, 'Forbidden')
    expect(await said(readTabSiteOrch(keyed))).toBeInstanceOf(SyncNeedsYouError)
    const plain = await said(readTabSiteOrch(open))
    expect(plain).not.toBeInstanceOf(SyncNeedsYouError)
    expect(plain.message).toBe('Example did not allow this (403).')
  })
  it('reads "not found" by whether a key could show it', async () => {
    answers(404)
    expect(await said(readTabSiteOrch(open))).toBeInstanceOf(SyncNotCoveredError)
    expect(await said(readTabSiteOrch(keyed))).toMatchObject({ message: 'Example does not show this. If it is private, add a key in Settings, Accounts.' })
    site.saved = true
    expect(await said(readTabSiteOrch(keyed))).toMatchObject({ message: 'Example does not show this with your key.' })
  })
  it('says in words that the site is down or did not send data', async () => {
    answers(503)
    expect((await said(readTabSiteOrch(open))).message).toBe('Example is not working just now (503).')
    answers(200, '<html>')
    expect((await said(readTabSiteOrch(open))).message).toBe('Example did not answer with data.')
  })
  it('sends nothing when the address needs a key that is not there, and stops at a redirect', async () => {
    const inUrl = { ...keyed, url: `${URL_}?key={{secret}}` }
    expect(await said(readTabSiteOrch(inUrl))).toBeInstanceOf(SyncNeedsYouError)
    expect(site.asked).toEqual([])
    site.saved = true
    answers(302)
    expect((await said(readTabSiteOrch(inUrl))).message).toBe('Example has moved this to another address (302).')
    expect(site.asked).toHaveLength(1)
  })
})
