// What the desktop app answers about the person's own `threads` repository.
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

/** No token saved, the token cannot see the repository, or it may only read it. */
export type GithubThreadsProblemBlock = 'no-token' | 'no-access' | 'read-only' | 'failed'
export type GithubThreadsAnswerBlock<T> = { ok: true; value: T } | { ok: false; problem: GithubThreadsProblemBlock; message: string }
