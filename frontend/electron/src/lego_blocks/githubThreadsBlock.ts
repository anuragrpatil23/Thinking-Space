// ⚠ SECURITY-CRITICAL: the one place the saved GitHub token writes anything.
//
// A person's conversations can be kept as issues in a repository of their own
// called `threads`: a channel or topic is an issue, a topic inside another is a
// sub-issue, a post is a comment. This does seven fixed things there and no
// other: read them, read one brief attached to one, comment, open one inside another, move one inside another,
// close one, take a label off. See docs/contracts/SECURITY.md.
//
// Main runs it on the Mac (githubThreadsIpcBlock.ts). On the iPhone and iPad
// the page does, with fewer of the six (src/services/lego_blocks/integrations/
// githubThreadsPageBlock.ts), so nothing here may need Node or Electron.
//
// Reading: what was read last is kept here and, encrypted, on this computer, so
// a page has something to show at once (`known`). `look` then asks only what is
// new. GitHub's `updatedAt` says when a post or a title changed but not when an
// issue was moved (measured 2026-12-17: 53 of 66 moves left it as it was, and a
// new topic is moved into place just after it is made), so a look also asks for
// every issue's place, labels and state, which is little.
//
// The repository is never named by the caller. It is the one the person chose in
// Settings, which main asks them about in its own window before keeping it
// (threadsSettingsIpcBlock.ts); until they choose, it is the one called
// `threads` that belongs to the token's own account, as GitHub answers it. So
// no caller can point this at another repository the token happens to reach. It
// must be private: a repository of that name can be public, and these are
// conversations. The caller passes numbers and words,
// each checked; never an address, a header or a token.

const API = 'https://api.github.com';
const REPO = 'threads';
const PAGE_LIMIT = 40;
/** The most GitHub gives in one answer. */
const PAGE_SIZE = 100;
const TIMEOUT_MS = 30_000;
const MAX_TITLE = 250;
const MAX_BODY = 60_000;
/** Of a brief: what is longer is read on GitHub. */
const MAX_BRIEF = 200_000;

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

/** Why something could not be done: no token saved, the token cannot see the repository or may only read it, or the repository is public. */
export type GithubThreadsProblemBlock = 'no-token' | 'no-access' | 'read-only' | 'public' | 'failed';
export type GithubThreadsAnswerBlock<T> = { ok: true; value: T } | { ok: false; problem: GithubThreadsProblemBlock; message: string };

class Problem extends Error {
  constructor(readonly problem: GithubThreadsProblemBlock, message: string) { super(message); }
}

/** The issues, and which state of them it is; `issues` is null when the caller has that state already. */
export interface GithubThreadsStateBlock { revision: number; issues: GithubThreadIssueBlock[] | null }

/** What was read last, as it is kept on this computer. `account` stands for the token it was read with, without holding it. */
export interface GithubThreadsCopyBlock { account: string; since: string; issues: GithubThreadIssueBlock[] }
export interface GithubThreadsCopyStoreBlock {
  /** Stands for some words without holding them; what it gives is written beside the copy. */
  hash: (text: string) => string;
  read: () => Promise<GithubThreadsCopyBlock | null>;
  write: (copy: GithubThreadsCopyBlock) => Promise<void>;
  drop: () => Promise<void>;
}

type ChosenRepo = { owner: string; name: string } | null;
/** Every question is asked inside the one repository. Its two names were checked before they got here (threadsRepoBlock). */
const inRepo = (repo: ChosenRepo) => (asked: string) => (repo
  ? `viewer { login } repository(owner: "${repo.owner}", name: "${repo.name}", followRenames: false) { isPrivate ${asked} }`
  : `viewer { login repository(name: "${REPO}", followRenames: false) { isPrivate ${asked} } }`);
type Question = (within: ReturnType<typeof inRepo>) => string;
const ISSUE = `number title body state createdAt updatedAt parent { number }
  labels(first: 10) { nodes { name } }
  comments(last: 100) { totalCount nodes { id body createdAt } }`;

const WHO_QUERY: Question = within => `query { ${within('')} }`;
const ALL_QUERY: Question = within => `query($after: String) { ${within(`
  issues(first: ${PAGE_SIZE}, after: $after, orderBy: { field: CREATED_AT, direction: ASC }) {
    pageInfo { hasNextPage endCursor } nodes { ${ISSUE} }
  }`)} }`;
/** What changed, and where each of the newest issues is now. */
const NEWS_QUERY: Question = within => `query($since: DateTime!) { ${within(`
  issues(first: 50, filterBy: { since: $since }, orderBy: { field: UPDATED_AT, direction: ASC }) {
    pageInfo { hasNextPage endCursor } nodes { ${ISSUE} }
  }
  places: issues(last: ${PAGE_SIZE}, orderBy: { field: CREATED_AT, direction: ASC }) {
    totalCount nodes { number state parent { number } labels(first: 10) { nodes { name } } }
  }`)} }`;

interface PlaceNode { number: number; state: string; parent: { number: number } | null; labels: { nodes: Array<{ name: string }> } }
interface IssueNode extends PlaceNode {
  title: string; body: string; createdAt: string; updatedAt: string;
  comments: { totalCount: number; nodes: Array<null | { id: string; body: string; createdAt: string }> };
}
interface IssuesPage { pageInfo: { hasNextPage: boolean; endCursor: string | null }; nodes: Array<IssueNode | null> }
interface Repository { isPrivate: boolean; issues: IssuesPage; places: { totalCount: number; nodes: Array<PlaceNode | null> } }
interface Answer { data?: null | { viewer?: null | { login: string; repository?: null | Repository }; repository?: null | Repository } }

const present = <T>(entry: T | null): entry is T => entry !== null;

const placeOf = (node: PlaceNode) => ({ open: node.state === 'OPEN', parent: node.parent?.number ?? null, labels: node.labels.nodes.map(label => label.name) });

const issueOf = (node: IssueNode): GithubThreadIssueBlock => ({
  number: node.number, title: node.title, body: node.body, createdAt: node.createdAt, ...placeOf(node),
  commentCount: node.comments.totalCount,
  comments: node.comments.nodes.filter(present).map(({ id, body, createdAt }) => ({ id, body, createdAt })),
});

const isSame = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
/** The newest of GitHub's own times; this computer's clock may be wrong. */
const newestOf = (nodes: IssueNode[], before = ''): string => nodes.reduce((newest, node) => (node.updatedAt > newest ? node.updatedAt : newest), before);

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
  copy?: GithubThreadsCopyStoreBlock; // left out where nothing is kept between starts
  /** The repository chosen in Settings; null for the token's own `threads`. */
  repo?: () => ChosenRepo;
}) {
  const chosen = (): ChosenRepo => deps.repo?.() ?? null;
  const called = (): string => { const repo = chosen(); return repo ? `${repo.owner}/${repo.name}` : REPO; };
  /** Where the threads are, learnt from GitHub with the token in use; asked again when the token or the choice changes. */
  let owner: { token: string; home: string } | null = null;
  /** What was read last, with the token it was read with. */
  let known: { token: string; since: string; issues: GithubThreadIssueBlock[] } | null = null;
  /** Goes up whenever `known` changes, and never down, so a page can say which state it has. */
  let revision = 0;
  /** Counts what was written here: an answer asked for before a write does not have it, and is not used. */
  let writes = 0;
  /** The repository everything here is about. */
  let place: string | null = null;
  /** One look at a time; the next waits for it. */
  let looking: Promise<unknown> = Promise.resolve();

  /** Stands for the token and the repository, so that what was read with another of either is never shown. */
  const accountOf = (copy: GithubThreadsCopyStoreBlock, token: string) => copy.hash(chosen() ? `${token} ${called()}` : token);

  function keep(next: NonNullable<typeof known>): void {
    const isNew = !known || known.token !== next.token || !isSame(known.issues, next.issues);
    const isLater = known?.since !== next.since;
    known = next;
    if (isNew) revision += 1;
    // A copy that could not be written is only a slower start next time.
    if (deps.copy && (isNew || isLater)) void deps.copy.write({ account: accountOf(deps.copy, next.token), since: next.since, issues: next.issues }).catch(() => undefined);
  }

  async function forget(): Promise<void> {
    if (known) revision += 1;
    known = null;
    owner = null;
    writes += 1;
    await deps.copy?.drop().catch(() => undefined);
  }

  /** Take up the copy kept on this computer, if it was read with this token; any other is dropped. */
  async function recall(token: string): Promise<void> {
    if (known?.token === token) return;
    const before = writes;
    const copy = await deps.copy?.read().catch(() => null) ?? null;
    if (before !== writes || known?.token === token) return;
    if (known || (deps.copy && copy && copy.account !== accountOf(deps.copy, token))) { await forget(); return; }
    if (copy) { known = { token, since: copy.since, issues: copy.issues }; revision += 1; }
  }

  /** Put what GitHub has just accepted into what is known, so it need not be asked back. */
  function wrote(token: string, change: (issues: GithubThreadIssueBlock[]) => GithubThreadIssueBlock[]): void {
    writes += 1;
    if (known?.token === token) keep({ ...known, issues: change(known.issues) });
  }
  const changed = (number: number, change: (issue: GithubThreadIssueBlock) => GithubThreadIssueBlock) =>
    (issues: GithubThreadIssueBlock[]) => issues.map(issue => (issue.number === number ? change(issue) : issue));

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
    if (response.status === 410 || (response.status === 404 && method === 'GET')) throw new Problem('failed', `That ${path.includes('/artifacts/') ? 'brief' : 'topic'} is no longer on GitHub.`);
    if (response.status === 403 || response.status === 404) {
      if (path.includes('/artifacts/')) throw new Problem('failed', 'GitHub does not let the saved token read that brief.');
      throw path === 'graphql'
        ? new Problem('no-access', `The saved token cannot see your ${called()} repository.`)
        : new Problem('read-only', `The saved token can read your ${called()} repository but not post in it.`);
    }
    if (response.status === 422 && path.endsWith('/sub_issues')) throw new Problem('failed', 'GitHub would not put it there. Topics can sit at most eight levels deep, and never inside themselves.');
    if (!response.ok) throw new Problem('failed', `GitHub answered ${response.status}. Try again in a moment.`);
    const text = await response.text();
    return text ? JSON.parse(text) : null;
  }

  async function savedToken(): Promise<string> {
    const token = await deps.token();
    if (!token) throw new Problem('no-token', 'No GitHub token is saved.');
    // The choice can change under a running app: what was read elsewhere goes, and nothing is written there.
    if (place !== called()) { if (place !== null) await forget(); place = called(); }
    return token;
  }

  /** One of the fixed questions above. Nothing in the answer is used before the repository is known to be the person's own and private. */
  async function read(token: string, question: Question, variables: Record<string, string | null> = {}): Promise<{ home: string; repository: Repository }> {
    const repo = chosen();
    const answer = await ask(token, 'POST', 'graphql', { query: question(inRepo(repo)), variables }) as Answer;
    const viewer = answer.data?.viewer;
    // No account in the answer means GitHub could not answer, not that the token lacks something.
    if (!viewer) throw new Problem('failed', 'GitHub could not answer. Try again in a moment.');
    const repository = repo ? answer.data?.repository : viewer.repository;
    if (!repository) throw new Problem('no-access', `The saved token cannot see your ${called()} repository.`);
    if (!/^[A-Za-z0-9-]{1,39}$/.test(viewer.login)) throw new Problem('failed', 'GitHub gave no usable account name.');
    if (repository.isPrivate !== true) {
      throw new Problem('public', `Your ${called()} repository on GitHub is public, so nothing is read or posted there. Make it private first.`);
    }
    const home = repo ? `${repo.owner}/${repo.name}` : `${viewer.login}/${REPO}`;
    owner = { token, home };
    return { home, repository };
  }

  async function readAll(token: string): Promise<NonNullable<typeof known>> {
    const nodes: IssueNode[] = [];
    let after: string | null = null;
    for (let turn = 0; turn < PAGE_LIMIT; turn += 1) {
      const { issues }: { issues: IssuesPage } = (await read(token, ALL_QUERY, { after })).repository;
      nodes.push(...issues.nodes.filter(present));
      if (!issues.pageInfo.hasNextPage) break;
      after = issues.pageInfo.endCursor;
    }
    return { token, since: newestOf(nodes), issues: nodes.map(issueOf) };
  }

  /** `from` with what is new in it; null when only reading everything again would do. */
  async function readNews(from: NonNullable<typeof known>): Promise<typeof known> {
    if (!from.since) return null;
    const { issues, places } = (await read(from.token, NEWS_QUERY, { since: from.since })).repository;
    if (issues.pageInfo.hasNextPage) return null;
    const nodes = issues.nodes.filter(present);
    const byNumber = new Map(from.issues.map(issue => [issue.number, issue]));
    for (const node of nodes) byNumber.set(node.number, issueOf(node));
    for (const node of places.nodes.filter(present)) {
      const issue = byNumber.get(node.number);
      if (!issue) return null;
      byNumber.set(node.number, { ...issue, ...placeOf(node) });
    }
    // Every issue was named, so one that was not is gone from GitHub.
    if (places.totalCount < byNumber.size && places.totalCount <= PAGE_SIZE) {
      const still = new Set(places.nodes.filter(present).map(node => node.number));
      for (const number of byNumber.keys()) if (!still.has(number)) byNumber.delete(number);
    }
    return { token: from.token, since: newestOf(nodes, from.since), issues: [...byNumber.values()].sort((a, b) => a.number - b.number) };
  }

  async function bringUpToDate(token: string, isWhole: boolean): Promise<void> {
    await recall(token);
    // Asked again when something was written meanwhile; a look that keeps being overtaken leaves what is known.
    for (let turn = 0; turn < 3; turn += 1) {
      const before = writes;
      const next = (!isWhole && known ? await readNews(known) : null) ?? await readAll(token);
      // The token was removed or changed while GitHub was answering: what it read is not kept.
      if (await deps.token() !== token) throw new Problem('failed', 'The GitHub token was changed. Look again.');
      if (before === writes) { keep(next); return; }
    }
    if (!known) throw new Problem('failed', 'GitHub could not answer. Try again in a moment.');
  }

  /** The address of something in the person's threads repository; the only place an address is put together. */
  async function write(token: string, method: string, below: string, body?: unknown): Promise<unknown> {
    const home = owner?.token === token ? owner.home : (await read(token, WHO_QUERY)).home;
    return ask(token, method, `repos/${home}/issues${below}`, body);
  }

  async function answered<T>(work: () => Promise<T>): Promise<GithubThreadsAnswerBlock<T>> {
    try {
      return { ok: true, value: await work() };
    } catch (error) {
      // What is out of reach, or open to anyone, is not kept here either.
      if (error instanceof Problem && ['no-token', 'no-access', 'public'].includes(error.problem)) await forget();
      if (error instanceof Problem) return { ok: false, problem: error.problem, message: error.message };
      return { ok: false, problem: 'failed', message: 'Could not reach GitHub.' };
    }
  }

  return {
    /** What was read last, without asking GitHub; null when there is nothing yet. */
    known: () => answered(async (): Promise<GithubThreadsStateBlock | null> => {
      await recall(await savedToken());
      return known && { revision, issues: known.issues };
    }),
    /** Ask GitHub what is new since, or everything. `has` is the state the caller shows. */
    look: (has: unknown, isWhole: unknown) => answered(async (): Promise<GithubThreadsStateBlock> => {
      const token = await savedToken();
      const mine = looking.then(() => bringUpToDate(token, isWhole === true));
      looking = mine.catch(() => undefined);
      await mine;
      return { revision, issues: has === revision ? null : known?.issues ?? [] };
    }),
    /** The words of one Markdown document attached to a topic. Whatever else can be attached there, a web page or a link, is not read. */
    brief: (number: unknown, artifact: unknown) => answered(async (): Promise<string> => {
      const of = issueNumber(number);
      const which = issueNumber(artifact);
      const token = await savedToken();
      // Asked each time, unlike for a write that follows a look: is the repository still the person's, and private?
      await read(token, WHO_QUERY);
      const answer = await write(token, 'GET', `/${of}/artifacts/${which}?per_page=1`) as null | { artifact?: unknown };
      const found = (answer?.artifact ?? answer) as null | { type?: unknown; body?: unknown };
      if (found?.type !== 'generic' && found?.type !== 'plan') throw new Problem('failed', 'That is not a brief.');
      if (typeof found.body !== 'string') throw new Problem('failed', 'GitHub gave no words for that brief.');
      if (found.body.length > MAX_BRIEF) throw new Problem('failed', 'That brief is too long to show here. Read it on GitHub.');
      return found.body;
    }),
    comment: (number: unknown, body: unknown) => answered(async () => {
      const to = issueNumber(number);
      const token = await savedToken();
      const made = await write(token, 'POST', `/${to}/comments`, { body: words(body, MAX_BODY) }) as null | { node_id?: string; body?: string; created_at?: string };
      const comment = { id: String(made?.node_id), body: String(made?.body), createdAt: String(made?.created_at) };
      wrote(token, changed(to, issue => (made?.node_id && made.created_at
        ? { ...issue, commentCount: issue.commentCount + 1, comments: [...issue.comments, comment].slice(-100) }
        : issue)));
    }),
    /** Open a topic inside another; gives its number. */
    open: (parent: unknown, title: unknown, body: unknown) => answered(async () => {
      const under = issueNumber(parent);
      const token = await savedToken();
      const opening = { title: words(title, MAX_TITLE), body: words(body, MAX_BODY) };
      const made = await write(token, 'POST', '', opening) as { id: number; number: number; created_at?: string };
      try {
        await write(token, 'POST', `/${under}/sub_issues`, { sub_issue_id: made.id });
      } catch (error) {
        // Outside any channel nobody would ever see it, and trying again would make a second one.
        await write(token, 'PATCH', `/${issueNumber(made.number)}`, { state: 'closed' }).catch(() => null);
        throw error;
      }
      wrote(token, issues => (made.created_at
        ? [...issues.filter(issue => issue.number !== made.number), { number: made.number, ...opening, open: true, createdAt: made.created_at, parent: under, labels: [], commentCount: 0, comments: [] }]
        : issues));
      return made.number;
    }),
    /** Put a topic, with all it holds, inside another instead of where it is. */
    move: (number: unknown, to: unknown) => answered(async () => {
      const moving = issueNumber(number);
      const under = issueNumber(to);
      if (moving === under) throw new Problem('failed', 'A topic cannot go inside itself.');
      const token = await savedToken();
      // GitHub takes the issue's own id here, not its number. It is looked up, so the caller passes numbers only.
      const { id } = await write(token, 'GET', `/${moving}`) as { id: number };
      await write(token, 'POST', `/${under}/sub_issues`, { sub_issue_id: id, replace_parent: true });
      wrote(token, changed(moving, issue => ({ ...issue, parent: under })));
    }),
    close: (number: unknown) => answered(async () => {
      const closing = issueNumber(number);
      const token = await savedToken();
      await write(token, 'PATCH', `/${closing}`, { state: 'closed' });
      wrote(token, changed(closing, issue => ({ ...issue, open: false })));
    }),
    removeLabel: (number: unknown, label: unknown) => answered(async () => {
      const from = issueNumber(number);
      const name = labelName(label);
      const token = await savedToken();
      await write(token, 'DELETE', `/${from}/labels/${name}`);
      wrote(token, changed(from, issue => ({ ...issue, labels: issue.labels.filter(entry => entry !== label) })));
    }),
    /** The token or the repository is gone or another: nothing that was read with it stays. */
    forget,
  };
}
