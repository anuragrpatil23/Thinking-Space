import type { Request, Voice } from './askedBlock'

// What a mail and a GitHub answer turn into. No fetching here: askedSyncOrch.ts does that.

export type NewVoice = Pick<Voice, 'request' | 'person' | 'from' | 'day' | 'source' | 'ref' | 'quote'>

export interface GithubIssue { number: number; title: string; body: string | null; created_at: string; user: { login: string; type?: string } | null; pull_request?: unknown }
export interface GithubRelease { name: string | null; tag_name: string; body: string | null; published_at: string | null; draft: boolean; prerelease: boolean }

const MOST = 1200
const cut = (text: string) => (text.length > MOST ? `${text.slice(0, MOST).trimEnd()}…` : text)

/** What the person wrote themselves: no earlier mails under it, no signature. */
export function ownWords(text: string): string {
  const lines: string[] = []
  for (const line of text.replace(/\r\n?/g, '\n').split('\n')) {
    if (/^\s*>/.test(line)) continue
    if (/^--\s*$/.test(line)) break
    if (/^(On|Am|Le|El|Il) .+(wrote|schrieb|a écrit|escribió|ha scritto)\s*:\s*$/.test(line.trim())) break
    if (/^-{2,}\s*(Original|Forwarded) message/i.test(line.trim())) break
    lines.push(line.trimEnd())
  }
  return cut(lines.join('\n').replace(/\n{3,}/g, '\n\n').trim())
}

/** `Mara Lind <mara@northwall.example>` in its two halves. */
export function senderOf(from: string): { name: string; address: string } {
  const match = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(from)
  const address = (match?.[2] ?? from).trim().toLowerCase()
  return { name: match?.[1]?.trim() || address.split('@')[0], address }
}

/** Issues somebody opened that are not in yet. The project's own bots and pull requests are not requests. */
export function issuesToVoices(issues: GithubIssue[], held: Voice[]): NewVoice[] {
  const known = new Set(held.filter(voice => voice.source === 'issue').map(voice => voice.ref))
  return issues
    .filter(issue => !issue.pull_request && issue.user?.type !== 'Bot' && !known.has(String(issue.number)))
    .map(issue => ({
      request: '', person: '', from: issue.user?.login ?? '', day: issue.created_at.slice(0, 10), source: 'issue', ref: String(issue.number),
      quote: [issue.title.trim(), ownWords(issue.body ?? '')].filter(Boolean).join('\n\n'),
    }))
}

/**
 * A release that names an issue ("Fixes #41") ships the request that issue belongs to, on the day
 * it was published. Only what is written: a release that names nothing changes nothing.
 */
export function shippedBy(releases: GithubRelease[], requests: Request[], voices: Voice[]): Array<{ id: string; shipped: string; link: string }> {
  const found = new Map<string, { id: string; shipped: string; link: string }>()
  const inOrder = releases.filter(release => release.published_at && !release.draft && !release.prerelease).sort((a, b) => (a.published_at ?? '').localeCompare(b.published_at ?? ''))
  for (const release of inOrder) {
    const day = (release.published_at ?? '').slice(0, 10)
    for (const [, number] of (release.body ?? '').matchAll(/(?:^|[^\w/&])#(\d+)\b/g)) {
      const voice = voices.find(entry => entry.source === 'issue' && entry.ref === number && entry.request && !entry.dismissed)
      const request = requests.find(entry => entry.id === voice?.request)
      if (!request || request.state === 'shipped' || found.has(request.id)) continue
      // An issue filed after the release cannot be what it shipped.
      if (voice?.day && voice.day > day) continue
      found.set(request.id, { id: request.id, shipped: day, link: release.name?.trim() || release.tag_name })
    }
  }
  return [...found.values()]
}

/** `owner/name`, from that or from the address of the page. Null when it is neither. */
export function repoOf(written: string): string | null {
  const match = /^(?:https?:\/\/github\.com\/)?([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/.exec(written.trim())
  return match ? match[1] : null
}

export const isGmail = (host: string) => /(^|\.)g(oogle)?mail\.com$/.test(host)

/** What the person asks of their mail is kept as Gmail's search words. A label alone is `label:"Name"`. */
export const wordsForLabel = (label: string) => `label:"${label}"`
export const labelIn = (words: string) => { const match = /^\s*label:(?:"([^"]+)"|(\S+))\s*$/.exec(words); return match?.[1] ?? match?.[2] ?? '' }
