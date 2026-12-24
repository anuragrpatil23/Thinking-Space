// Which lines of a Claude Code transcript the session parse takes anything from, and what of them.
// Nine tenths of a transcript is what tools gave back: whole files, pictures, records of requests. It is left
// out here, on the bytes, so it never becomes a string in main or in the page: a start with 750 MB of busy
// sessions carried 1.6 GB of it across, to throw it away (`weigh --vault real`, 2026-12-24).

type Line = Record<string, unknown>;

const QUOTE = 0x22;
const BACKSLASH = 0x5c;
const TYPE = Buffer.from('"type":"');
/** The only kinds of line the session parse (`claudeTranscriptLineBlock`) reads. One it is to read from now on has to be added here. */
const KINDS = ['user"', 'assistant"', 'ai-title"', 'agent-name"', 'custom-title"'].map((kind) => Buffer.from(kind));
/** What stands before the bytes of a picture or a file, which are never somebody's words. Claude Code writes a picture
 *  a tool gave back twice, once under each name; Codex writes it as an address. */
const BYTES_OF = ['"data":', '"base64":'].map((name) => Buffer.from(name));
const PICTURE_ADDRESS = Buffer.from('data:image/');
const BASE64 = /^[\w+/=-]+$/;
/** A text longer than this can be emptied: no id, time, flag or path is. */
const LONG_TEXT = 1024;

/** Whether the line is, or may be, of a kind the parse reads. A quote inside a text is written \", so a kind is never
 *  found in what somebody wrote. A line that names no type the way Claude Code writes it is kept: not known is not useless. */
function mayBeRead(line: Buffer): boolean {
  let at = line.indexOf(TYPE);
  if (at < 0) return true;
  for (; at >= 0; at = line.indexOf(TYPE, at + TYPE.length)) {
    const from = at + TYPE.length;
    if (KINDS.some((kind) => line.compare(kind, 0, kind.length, from, Math.min(line.length, from + kind.length)) === 0)) return true;
  }
  return false;
}

/** Whether the text in quotes from `open` to `close` is the bytes of a picture or a file. */
function isBytes(line: Buffer, open: number, close: number): boolean {
  if (line.compare(PICTURE_ADDRESS, 0, PICTURE_ADDRESS.length, open + 1, open + 1 + PICTURE_ADDRESS.length) === 0) return true;
  return BYTES_OF.some((name) => open >= name.length && line.compare(name, 0, name.length, open - name.length, open) === 0)
    && BASE64.test(line.toString('latin1', open + 1, Math.min(close, open + 1 + LONG_TEXT)));
}

/** The line with its long texts emptied, all of them or only the pictures' data; null when it has none. */
function withoutLongTexts(line: Buffer, isOnlyData: boolean): string | null {
  const parts: string[] = [];
  let kept = 0;
  for (let at = 0; at < line.length; at++) {
    if (line[at] !== QUOTE) continue;
    const open = at;
    for (at++; at < line.length && line[at] !== QUOTE; at++) if (line[at] === BACKSLASH) at++;
    if (at - open <= LONG_TEXT || at >= line.length) continue;
    if (isOnlyData && !isBytes(line, open, at)) continue;
    parts.push(line.toString('utf-8', kept, open + 1));
    kept = at;
  }
  return kept === 0 ? null : parts.join('') + line.toString('utf-8', kept);
}

function parse(text: string): Line | null {
  try {
    return JSON.parse(text) as Line;
  } catch {
    return null;
  }
}

/** Whether the parse can do without every long text of this line: it holds only what tools gave back, or it is an
 *  agent's and starts nothing in the background (what such a start is called comes from its own words). */
function needsNoLongText(line: Line | null): boolean {
  const content = (line?.message as Line | undefined)?.content;
  if (!Array.isArray(content)) return false;
  const blocks = content as Array<Line | null>;
  if (line?.type === 'user') return blocks.every((block) => block?.type === 'tool_result');
  return line?.type === 'assistant' && !blocks.some((block) =>
    block?.type === 'tool_use' && (block.name === 'Agent' || block.name === 'Task' || (block.input as Line | undefined)?.run_in_background === true));
}

/**
 * Takes a transcript's lines one after another and gives back each as the session parse needs it, or null for one
 * it needs nothing from. What a person or another session said always comes whole. The first lines are kept whatever their
 * kind, until the session's id and folder were in one: the parse takes those from any line.
 */
export function transcriptLinesBlock(source: 'claude' | 'codex'): (line: Buffer) => string | null {
  let hasId = false;
  let hasFolder = false;
  return (line) => {
    if (source !== 'claude') return line.toString('utf-8');
    if (!hasId || !hasFolder) {
      const first = parse(line.toString('utf-8'));
      hasId ||= typeof first?.sessionId === 'string' && first.sessionId !== '';
      hasFolder ||= typeof first?.cwd === 'string' && first.cwd !== '';
    } else if (!mayBeRead(line)) return null;
    const short = line.length > LONG_TEXT ? withoutLongTexts(line, false) : null;
    if (short === null || needsNoLongText(parse(short))) return short ?? line.toString('utf-8');
    return withoutLongTexts(line, true) ?? line.toString('utf-8');
  };
}

/** The line for somebody who reads the talk itself, what tools gave back included: without the bytes of pictures, and
 *  a record that is no part of the talk without its long texts (Claude Code keeps whole requests in the transcript). It
 *  still comes, since it may be the first to say the session's folder. */
export function transcriptTalkLineBlock(source: 'claude' | 'codex', line: Buffer): string {
  const isTalk = source !== 'claude' || mayBeRead(line);
  return (line.length > LONG_TEXT ? withoutLongTexts(line, isTalk) : null) ?? line.toString('utf-8');
}
