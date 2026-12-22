// What a setting may be, and the check that a value is allowed before it is
// kept. Pure: `thinkspc settings`, main and the page all use this one copy.

export type SettingKindBlock =
  | { type: 'choice'; values: readonly string[] }
  | { type: 'switch' }
  | { type: 'number'; min: number; max: number; step: number }
  /** `check` throws, in words for the person, on text that cannot be kept, and may tidy it. */
  | { type: 'text'; says: string; check: (text: string) => string }
  /** Anything with more to it, written as JSON. `check` throws, or gives it back as it is kept. */
  | { type: 'json'; says: string; check: (value: unknown) => unknown };

const TRUE = new Set(['on', 'true', 'yes']);
const FALSE = new Set(['off', 'false', 'no']);

/** What may be given, in a few words. */
export function saySettingKindBlock(kind: SettingKindBlock): string {
  if (kind.type === 'choice') return kind.values.join(' | ');
  if (kind.type === 'switch') return 'on | off';
  if (kind.type === 'number') return `${kind.min} to ${kind.max}${kind.step === 1 ? '' : `, in steps of ${kind.step}`}`;
  return kind.says;
}

/** The value as it may be kept. Throws on one that may not: a value is refused, never quietly changed to another. */
export function checkSettingValueBlock(kind: SettingKindBlock, value: unknown): unknown {
  const refuse = (): never => { throw new Error(`It takes ${saySettingKindBlock(kind)}.`); };
  if (kind.type === 'choice') return typeof value === 'string' && kind.values.includes(value) ? value : refuse();
  if (kind.type === 'switch') return typeof value === 'boolean' ? value : refuse();
  if (kind.type === 'number') {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < kind.min || value > kind.max) return refuse();
    return Math.abs(value / kind.step - Math.round(value / kind.step)) < 1e-9 ? value : refuse();
  }
  if (kind.type === 'text') return typeof value === 'string' ? kind.check(value.trim()) : refuse();
  return kind.check(value);
}

/** Words from the command line as a checked value. */
export function readSettingWordsBlock(kind: SettingKindBlock, words: string): unknown {
  const text = words.trim();
  if (kind.type === 'switch') {
    const said = text.toLowerCase();
    return checkSettingValueBlock(kind, TRUE.has(said) ? true : FALSE.has(said) ? false : text);
  }
  if (kind.type === 'number') return checkSettingValueBlock(kind, text === '' ? NaN : Number(text));
  if (kind.type !== 'json') return checkSettingValueBlock(kind, text);
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { throw new Error(`That is not JSON. It takes ${kind.says}.`); }
  return checkSettingValueBlock(kind, parsed);
}

export function showSettingValueBlock(value: unknown): string {
  if (value === undefined || value === null) return 'not set';
  if (typeof value === 'boolean') return value ? 'on' : 'off';
  return typeof value === 'string' ? value || '(empty)' : JSON.stringify(value);
}

// ── Checks more than one setting uses ──

export const sameSettingValueBlock = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** A list of words: each trimmed, none empty, none twice. */
export const wordListKindBlock = (says: string, check: (item: string) => string = item => item, max = 500): SettingKindBlock => ({
  type: 'json',
  says: `a JSON list of ${says}`,
  check: (value) => {
    if (!Array.isArray(value) || value.length > max || value.some(item => typeof item !== 'string' || !item.trim() || item.length > 2000)) {
      throw new Error(`It takes a JSON list of ${says}.`);
    }
    return [...new Set((value as string[]).map(item => check(item.trim())))];
  },
});

export const textKindBlock = (says: string, max: number, pattern?: RegExp): SettingKindBlock => ({
  type: 'text',
  says,
  check: (text) => {
    if (text.length > max || (pattern && !pattern.test(text))) throw new Error(`It takes ${says}.`);
    return text;
  },
});

/** `#rrggbb`, lowercase, or a refusal. */
export function checkHexColourBlock(value: unknown): string {
  const hex = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (/^#[0-9a-f]{6}$/.test(hex)) return hex;
  if (/^#[0-9a-f]{3}$/.test(hex)) return `#${[...hex.slice(1)].map(c => c + c).join('')}`;
  throw new Error('A colour is written #rrggbb.');
}
