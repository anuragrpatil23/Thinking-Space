// A topic's brief as a document of its own: GitHub calls it an issue artifact,
// a Markdown file attached to one issue that keeps its earlier versions. The
// post carries only its number, so the conversation stays short. Writing one
// needs no more than the Issues permission the sessions' bot has.

import { plainThreadWordsBlock, quietThreadWordsBlock } from '../units/threadPostBlock'

const NAME = 'The brief'
/** Asked again after these: a command that ends half way leaves a topic without its brief. */
const WAITS_MS = [2000, 3000]
/** GitHub does not let the bot, does not have this here, or does not take these words: asking again would not help. */
const REFUSED: ReadonlySet<unknown> = new Set([403, 404, 410, 422])

interface Artifact { number: number; type: string; body: string; html_url?: string }
/** Where a brief is: `url` only when GitHub gave one of its own. */
export interface AttachedBriefBlock { number: number; url: string | null; isChanged: boolean }
export type BriefAnswerBlock = AttachedBriefBlock | { refused: string }

const statusOf = (error: unknown): unknown => (error as { status?: unknown } | null)?.status

export function createThreadBriefsBlock({ github, issuesAt, wait }: {
  github: (method: string, below: string, body?: unknown) => Promise<unknown>
  issuesAt: string
  wait: (ms: number) => Promise<void>
}) {
  const at = (issue: number): string => `${issuesAt}/${issue}/artifacts`

  /** Looks first, so that given twice it is there once: the same words are found, `known` is changed, and only else one is made. */
  async function put(issue: number, words: string, known: readonly number[]): Promise<AttachedBriefBlock> {
    const there = (await github('GET', `${at(issue)}?type=generic&per_page=100`) as Artifact[])
    const same = there.find(({ body }) => plainThreadWordsBlock(body) === plainThreadWordsBlock(words))
    const before = same ?? known.map(number => there.find(artifact => artifact.number === number)).find(Boolean)
    const body = quietThreadWordsBlock(words)
    const now = same ?? (before
      ? await github('PATCH', `${at(issue)}/${before.number}`, { body })
      : await github('POST', at(issue), { type: 'generic', name: NAME, body })) as Artifact
    const number = before?.number ?? now?.number
    if (!Number.isSafeInteger(number)) throw new Error('GitHub did not say where it put the brief.')
    const url = now.html_url && /^https:\/\/github\.com\/[^\s()<>]+$/.test(now.html_url) ? now.html_url : null
    return { number, url, isChanged: !same }
  }

  return {
    /** `known`: the ones the topic's posts name, the latest first. */
    async attach(issue: number, words: string, known: readonly number[]): Promise<BriefAnswerBlock> {
      for (const pause of [...WAITS_MS, null]) {
        try { return await put(issue, words, known) } catch (error) {
          if (REFUSED.has(statusOf(error))) return { refused: (error as Error).message }
          if (pause === null) throw error
          await wait(pause)
        }
      }
      throw new Error('Could not reach GitHub.')
    },

    async read(issue: number, artifact: number): Promise<string> {
      try {
        const found = await github('GET', `${at(issue)}/${artifact}?per_page=1`) as Artifact | { artifact: Artifact }
        return plainThreadWordsBlock(('artifact' in found ? found.artifact : found).body)
      } catch (error) {
        if (statusOf(error) === 404 || statusOf(error) === 410) throw new Error('The brief is no longer attached to that topic.')
        throw error
      }
    },
  }
}
