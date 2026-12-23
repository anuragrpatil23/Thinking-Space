// What may stand in the error log: a text from anywhere (a page, a library, a server's answer) with
// everything that could open something blanked, control characters gone and its length held.
// It cannot know a password that stands in a sentence with nothing in front of it; so nothing is
// logged on purpose but errors. Pure. Contract: docs/contracts/SECURITY.md, "The error log".

const GONE = '[hidden]';
/** Read no more than this of one text, however long it is: the patterns below cost time. */
const READ_CHARS = 20_000;

/** Names whose value is never kept: `password: …`, `"api_key":"…"`, `X-Auth-Token=…`. */
const NAMES = String.raw`[\w-]{0,30}(?:passw(?:or)?d|passwort|passphrase|pwd|secret|token|api[-_ ]?key|access[-_ ]?key|private[-_ ]?key|authorization|cookie|credentials?|session[-_ ]?id|signature)[\w-]{0,20}`;
const VALUE = String.raw`(?:"(?:[^"\\\n]|\\.)*"?|'(?:[^'\\\n]|\\.)*'?|[^\s,;&"'})\]]+)`;

const RULES: Array<[RegExp, string]> = [
  // A private key, whole or cut short
  [/-----BEGIN [A-Z ]*(?:KEY|CERTIFICATE)[A-Z ]*-----[\s\S]*?(?:-----END [A-Z ]*-----|$)/g, GONE],
  // An address: the name and password in it, and every value of its query or fragment
  [/(\b[a-z][\w+.-]{1,20}:\/\/)[^\s/@"'<>]{1,300}@/gi, `$1${GONE}@`],
  [/([?&#][\w.[\]%~-]{1,80}=)[^\s&#"'<>)]+/g, `$1${GONE}`],
  // `Authorization: Bearer …` before the names, which would keep the second word
  [/\b(Bearer|Basic|Digest|Negotiate)\s+[\w.~+/=-]{6,}/gi, `$1 ${GONE}`],
  [new RegExp(String.raw`(["']?\b${NAMES}["']?\s*(?:[:=]|=>|\bis\b)\s*)(?!(?:Bearer|Basic|Digest|Negotiate) \[)${VALUE}`, 'gi'), `$1${GONE}`],
  // A sign-in code is four to ten digits or two short groups, said to be one
  [/\b((?:one[- ]time |verification |sign[- ]?in |login |security )?(?:code|otp|pin|passcode)["']?(?:\s+is)?\s*[:=]?\s*["']?)(?:\d[\d -]{2,9}\d|[A-Z0-9]{4}-[A-Z0-9]{4})\b/gi, `$1${GONE}`],
  // Keys known by how they begin
  [/\b(?:sk|pk|rk)[-_][\w-]{12,}|\b(?:gh[pousr]_|github_pat_|glpat-|hf_|npm_|xox[a-z]-|xapp-|ya29\.|AIza|AKIA|ASIA|SG\.|1\/\/0)[\w.-]{8,}/g, GONE],
  [/\beyJ[\w-]{5,}(?:\.[\w-]*){0,4}/g, GONE],
  [/\b(?:bot)?\d{6,12}:[\w-]{25,}/g, GONE],
  // And whatever else is long and drawn by lot: letters with digits in one run
  [/(?<![\w/.-])(?=[A-Za-z_+=]*\d)(?=[\d_+=]*[A-Za-z])[\w+=]{24,}(?![\w/])/g, GONE],
  [/(?<![\w/.-])(?=[\w+=-]*\d)(?=[\w+=-]*[a-z])(?=[\w+=-]*[A-Z])[\w+=-]{32,}(?![\w/.])/g, GONE],
];

/** Everything that could open something, blanked. */
export function blankSecretsBlock(text: string): string {
  return RULES.reduce((left, [pattern, put]) => left.replace(pattern, put), text);
}

const cut = (text: string, limit: number) => (text.length > limit ? `${text.slice(0, limit)}…` : text);
const HOME = /\/Users\/[^/\s"')]+/g;

/** Ready to be written: `lines` keeps line breaks (a stack), else it is one line. */
export function problemTextBlock(raw: unknown, limit: number, lines = false): string {
  let text = typeof raw === 'string' ? raw : raw === undefined || raw === null ? '' : String(raw);
  // Never cut through a key: what is left of it would no longer look like one
  if (text.length > READ_CHARS) text = text.slice(0, READ_CHARS).replace(/\S+$/, '');
  // Characters that move the cursor, turn the writing round or are not seen
  text = text.replace(/\r\n?|[\u2028\u2029]/g, '\n').replace(/[\p{Cc}\p{Cf}]/gu, letter => (letter === '\n' ? '\n' : letter === '\t' ? ' ' : ''));
  text = blankSecretsBlock(text).replace(HOME, '~');
  return cut(lines ? text.replace(/\n{2,}/g, '\n').trim() : text.replace(/\s*\n\s*/g, ' / ').trim(), limit);
}

export interface ProblemWordsBlock { message: string; stack: string }

/** A console text or an error's own stack, in what it says and where it was. */
export function splitProblemBlock(text: string): ProblemWordsBlock {
  const lines = text.slice(0, READ_CHARS).split('\n');
  const at = lines.findIndex(line => /^\s+at\s|^[^\s@]*@\S+:\d+/.test(line));
  return at < 0 ? { message: text, stack: '' } : { message: lines.slice(0, at).join('\n'), stack: lines.slice(at).join('\n') };
}

/** The place in the app without what it was opened with: `/thinking-space?file=…` is `/thinking-space`. */
export function problemPageBlock(address: unknown): string {
  if (typeof address !== 'string' || !address) return '';
  const route = address.includes('#') ? address.slice(address.indexOf('#') + 1) : address.replace(/^[a-z][\w+.-]*:\/\/[^/]*/i, '');
  return problemTextBlock(route.split(/[?#]/)[0], 80);
}

/** What a page told of an error it caught (tellMainOfErrorBlock.ts). Its stack begins with the error's own words. */
export function toldProblemBlock(json: string): ProblemWordsBlock {
  const told = JSON.parse(json) as { message?: unknown; stack?: unknown };
  const says = String(told.message ?? '');
  if (typeof told.stack !== 'string') return { message: says, stack: '' };
  const { message, stack } = splitProblemBlock(told.stack);
  if (!stack) return { message: says, stack: '' };
  const own = message.trim();
  return { message: !own ? says : !says || own.endsWith(says.trim()) ? own : `${says} (${own})`, stack };
}
