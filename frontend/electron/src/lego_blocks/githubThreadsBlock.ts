// ⚠ SECURITY-CRITICAL: the one place the saved GitHub token writes anything.
//
// A person's conversations can be kept as issues in a repository of their own
// called `threads`: a channel or topic is an issue, a topic inside another is a
// sub-issue, a post is a comment. This does six fixed things there and no
// other: list them, comment, open one inside another, move one inside another,
// close one, take a label off. See docs/contracts/SECURITY.md.
//
// The repository is never named by the caller. It is the one called `threads`
// that belongs to the token's own account, as GitHub answers it, so no caller
// can point this at another repository the token happens to reach. It must be
// private: someone can own a public repository that happens to be called
// `threads`, and these are conversations. The caller passes numbers and words,
// each checked; never an address, a header or a token.

const API = 'https://api.github.com';
const REPO = 'threads';
const PAGE_LIMIT = 40;
const TIMEOUT_MS = 30_000;
const MAX_TITLE = 250;
const MAX_BODY = 60_000;

export interface GithubThreadIssueBlock {
  number: number;
  title: string;
  body: string;
  open: boolean;
  createdAt: string;
  parent: number | null;
  labels: string[];
  /** Comments GitHub holds; `comments` has the newest hundred at most. */
  commentCount: number;
  comments: Array<{ id: string; body: string; createdAt: string }>;
}

/** Why something could not be done: no token saved, the token cannot see the repository, or may only read it. */
export type GithubThreadsProblemBlock = 'no-token' | 'no-access' | 'read-only' | 'failed';
export type GithubThreadsAnswerBlock<T> = { ok: true; value: T } | { ok: false; problem: GithubThreadsProblemBlock; message: string };

class Problem extends Error {
  constructor(readonly problem: GithubThreadsProblemBlock, message: string) { super(message); }
}

const LIST_QUERY = `query($after: String) {
  viewer { login repository(name: "${REPO}", followRenames: false) {
    isPrivate
    issues(first: 50, after: $after, orderBy: { field: CREATED_AT, direction: ASC }) {
      pageInfo { hasNextPage endCursor }
      nodes {
        number title body state createdAt parent { number }
        labels(first: 10) { nodes { name } }
        comments(last: 100) { totalCount nodes { id body createdAt } }
      }
    }
  } }
}`;

interface IssuesPage {
  pageInfo: { hasNextPage: boolean; endCursor: string | null };
  nodes: Array<null | {
    number: number; title: string; body: string; state: string; createdAt: string; parent: { number: number } | null;
    labels: { nodes: Array<{ name: string }> };
    comments: { totalCount: number; nodes: Array<null | { id: string; body: string; createdAt: string }> };
  }>;
}

interface ListAnswer {
  data?: null | { viewer?: null | { login: string; repository: null | { isPrivate: boolean; issues: IssuesPage } } };
}

const issueNumber = (value: unknown): number => {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) throw new Problem('failed', 'That topic is not valid.');
  return value;
};

const words = (value: unknown, limit: number): string => {
  if (typeof value !== 'string' || value.trim() === '') throw new Problem('failed', 'There is nothing written.');
  if (value.length > limit) throw new Problem('failed', 'That is too long to post.');
  return value;
};

/** A label's place in an address. "." and ".." are not names there: they would climb to another address. */
const labelName = (value: unknown): string => {
  const label = words(value, 50);
  if (/^\.+$/.test(label)) throw new Problem('failed', 'That label is not valid.');
  return encodeURIComponent(label);
};

/** GitHub says 403 both for "not allowed" and for "too many requests"; only its headers tell them apart. */
const isTooMany = (response: Response): boolean =>
  response.status === 429 || (response.status === 403 && (response.headers.has('retry-after') || response.headers.get('x-ratelimit-remaining') === '0'));

export function createGithubThreadsBlock(deps: {
  fetch: (url: string, init: RequestInit) => Promise<Response>;
  token: () => Promise<string | null>;
}) {
  /** Whose `threads` it is, learnt from GitHub with the token in use; asked again when the token changes. */
  let owner: { token: string; login: string } | null = null;

  async function ask(token: string, method: string, path: string, body?: unknown): Promise<unknown> {
    const response = await deps.fetch(`${API}/${path}`, {
      method,
      // Following a redirect could carry the token to another site.
      redirect: 'error',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
        'User-Agent': 'Thinking-Space',
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (response.status === 401) throw new Problem('no-access', 'GitHub did not accept the saved token. It may have expired.');
    if (isTooMany(response)) throw new Problem('failed', 'GitHub has been asked too often. Try again in a few minutes.');
    // A label that is already off is what was wanted: a session may have taken it off a moment ago.
    if (response.status === 404 && method === 'DELETE') return null;
    if (response.status === 410 || (response.status === 404 && method === 'GET')) throw new Problem('failed', 'That topic is no longer on GitHub.');
    if (response.status === 403 || response.status === 404) {
      throw path === 'graphql'
        ? new Problem('no-access', `The saved token cannot see your ${REPO} repository.`)
        : new Problem('read-only', `The saved token can read your ${REPO} repository but not post in it.`);
    }
    if (response.status === 422 && path.endsWith('/sub_issues')) throw new Problem('failed', 'GitHub would not put it there. Topics can sit at most eight levels deep, and never inside themselves.');
    if (!response.ok) throw new Problem('failed', `GitHub answered ${response.status}. Try again in a moment.`);
    const text = await response.text();
    return text ? JSON.parse(text) : null;
  }

  async function savedToken(): Promise<string> {
    const token = await deps.token();
    if (!token) throw new Problem('no-token', 'No GitHub token is saved.');
    return token;
  }

  async function page(token: string, after: string | null): Promise<{ login: string; issues: IssuesPage }> {
    const answer = await ask(token, 'POST', 'graphql', { query: LIST_QUERY, variables: { after } }) as ListAnswer;
    const viewer = answer.data?.viewer;
    // No account in the answer means GitHub could not answer, not that the token lacks something.
    if (!viewer) throw new Problem('failed', 'GitHub could not answer. Try again in a moment.');
    if (!viewer.repository) throw new Problem('no-access', `The saved token cannot see your ${REPO} repository.`);
    if (!/^[A-Za-z0-9-]{1,39}$/.test(viewer.login)) throw new Problem('failed', 'GitHub gave no usable account name.');
    if (viewer.repository.isPrivate !== true) {
      owner = null;
      throw new Problem('failed', `Your ${REPO} repository on GitHub is public, so nothing is read or posted there. Make it private first.`);
    }
    owner = { token, login: viewer.login };
    return { login: viewer.login, issues: viewer.repository.issues };
  }

  /** The address of something in the person's own `threads`; the only place an address is put together. */
  async function write(method: string, below: string, body?: unknown): Promise<unknown> {
    const token = await savedToken();
    const login = owner?.token === token ? owner.login : (await page(token, null)).login;
    return ask(token, method, `repos/${login}/${REPO}/issues${below}`, body);
  }

  async function answered<T>(work: () => Promise<T>): Promise<GithubThreadsAnswerBlock<T>> {
    try {
      return { ok: true, value: await work() };
    } catch (error) {
      if (error instanceof Problem) return { ok: false, problem: error.problem, message: error.message };
      return { ok: false, problem: 'failed', message: 'Could not reach GitHub.' };
    }
  }

  return {
    list: () => answered(async () => {
      const token = await savedToken();
      const issues: GithubThreadIssueBlock[] = [];
      let after: string | null = null;
      for (let turn = 0; turn < PAGE_LIMIT; turn += 1) {
        const { nodes, pageInfo }: IssuesPage = (await page(token, after)).issues;
        for (const node of nodes) {
          if (!node) continue;
          issues.push({
            number: node.number, title: node.title, body: node.body, open: node.state === 'OPEN', createdAt: node.createdAt,
            parent: node.parent?.number ?? null,
            labels: node.labels.nodes.map(label => label.name),
            commentCount: node.comments.totalCount,
            comments: node.comments.nodes.filter(comment => comment !== null),
          });
        }
        if (!pageInfo.hasNextPage) break;
        after = pageInfo.endCursor;
      }
      return issues;
    }),
    comment: (number: unknown, body: unknown) => answered(async () => {
      await write('POST', `/${issueNumber(number)}/comments`, { body: words(body, MAX_BODY) });
    }),
    /** Open a topic inside another; gives its number. */
    open: (parent: unknown, title: unknown, body: unknown) => answered(async () => {
      const under = issueNumber(parent);
      const made = await write('POST', '', { title: words(title, MAX_TITLE), body: words(body, MAX_BODY) }) as { id: number; number: number };
      try {
        await write('POST', `/${under}/sub_issues`, { sub_issue_id: made.id });
      } catch (error) {
        // Outside any channel nobody would ever see it, and trying again would make a second one.
        await write('PATCH', `/${issueNumber(made.number)}`, { state: 'closed' }).catch(() => null);
        throw error;
      }
      return made.number;
    }),
    /** Put a topic, with all it holds, inside another instead of where it is. */
    move: (number: unknown, to: unknown) => answered(async () => {
      const moving = issueNumber(number);
      const under = issueNumber(to);
      if (moving === under) throw new Problem('failed', 'A topic cannot go inside itself.');
      // GitHub takes the issue's own id here, not its number. It is looked up, so the caller passes numbers only.
      const { id } = await write('GET', `/${moving}`) as { id: number };
      await write('POST', `/${under}/sub_issues`, { sub_issue_id: id, replace_parent: true });
    }),
    close: (number: unknown) => answered(async () => {
      await write('PATCH', `/${issueNumber(number)}`, { state: 'closed' });
    }),
    removeLabel: (number: unknown, label: unknown) => answered(async () => {
      await write('DELETE', `/${issueNumber(number)}/labels/${labelName(label)}`);
    }),
  };
}
