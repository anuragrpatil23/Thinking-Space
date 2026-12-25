import type { ThreadsSettingsApiBlock } from './threadsSettingsBlock'

// What the app answers about the person's own threads repository.
// The same shapes as electron/src/lego_blocks/githubThreadsBlock.ts, which makes
// the requests: change both together.

export interface GithubThreadIssueBlock {
  number: number
  title: string
  body: string
  open: boolean
  createdAt: string
  /** The issue it is nested in. */
  parent: number | null
  labels: string[]
  /** Comments GitHub holds; `comments` has the newest hundred at most. */
  commentCount: number
  comments: Array<{ id: string; body: string; createdAt: string }>
}

/** No token saved, the token cannot see the repository or may only read it, the repository is public, or this
 *  is a browser (only the desktop, iPhone and iPad apps reach GitHub for a tab; a page shows that calmly, not as a failure). */
export type GithubThreadsProblemBlock = 'no-token' | 'no-access' | 'read-only' | 'public' | 'not-desktop' | 'failed'
/** The issues, and which state of them it is; `issues` is null when the caller has that state already. */
export interface GithubThreadsStateBlock { revision: number; issues: GithubThreadIssueBlock[] | null }
export type GithubThreadsAnswerBlock<T> = { ok: true; value: T } | { ok: false; problem: GithubThreadsProblemBlock; message: string }

/** The doors to it on `window.electronAPI`; absent outside the desktop app. */
export interface GithubThreadsApiBlock extends ThreadsSettingsApiBlock {
  githubThreadsKnown?(): Promise<GithubThreadsAnswerBlock<GithubThreadsStateBlock | null>>
  githubThreadsLook?(has: number, isWhole: boolean): Promise<GithubThreadsAnswerBlock<GithubThreadsStateBlock>>
  githubThreadsBrief?(number: number, artifact: number): Promise<GithubThreadsAnswerBlock<string>>
  githubThreadsComment?(number: number, body: string): Promise<GithubThreadsAnswerBlock<void>>
  githubThreadsOpen?(parent: number, title: string, body: string): Promise<GithubThreadsAnswerBlock<number>>
  githubThreadsMove?(number: number, to: number): Promise<GithubThreadsAnswerBlock<void>>
  githubThreadsClose?(number: number): Promise<GithubThreadsAnswerBlock<void>>
  githubThreadsRemoveLabel?(number: number, label: string): Promise<GithubThreadsAnswerBlock<void>>
}
