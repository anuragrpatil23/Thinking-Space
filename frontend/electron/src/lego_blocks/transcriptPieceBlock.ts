import * as fsPromises from 'fs/promises';
import { transcriptLinesBlock } from './transcriptLineBlock';

/** About how much of a transcript is read for one piece; a piece ends at the end of a line, so it can run past this. */
export const TRANSCRIPT_PIECE_BYTES = 8 * 1024 * 1024;

const NEWLINE = 0x0a;

export interface TranscriptPieceBlock {
  /** The piece's lines that the session parse reads anything from (`transcriptLineBlock.ts`), each with its line end. */
  text: string;
  /** Where the next piece starts, in bytes; null at the end of the file. */
  next: number | null;
  /** Up to here every line was looked at: where to go on once the file has grown. A last line still being written is not in it. */
  end: number;
  /** `offset` was in the middle of a line. The rest of that line is left out. */
  isCut: boolean;
}

const isJson = (line: Buffer): boolean => { try { JSON.parse(line.toString('utf-8')); return true; } catch { return false; } };

/** One piece after another, whoever asks, so that all of them can use the one buffer; it goes when nobody waits. */
let turn: Promise<unknown> = Promise.resolve();
let waiting = 0;
let shared: Buffer | null = null;

/**
 * One piece of a transcript, from byte `offset` to the end of the last whole line in the next ~8 MB. Read piece by
 * piece, a transcript is never held whole on either side: a 350 MB one read whole was about 700 MB as a string here
 * and again in the page (measured 2026-12-18). It is cut on the bytes at a newline, which is never part of a longer
 * UTF-8 character. A line longer than a piece is read on until it ends.
 */
export async function readTranscriptPieceBlock(
  abs: string,
  offset: number,
  source: 'claude' | 'codex',
  pieceBytes = TRANSCRIPT_PIECE_BYTES,
): Promise<TranscriptPieceBlock> {
  if (!Number.isSafeInteger(offset) || offset < 0) throw new Error(`Bad transcript offset: ${offset}`);
  waiting++;
  const mine = turn.then(() => readPiece(abs, offset, source, pieceBytes)).finally(() => {
    if (--waiting === 0) shared = null;
  });
  turn = mine.catch(() => undefined);
  return mine;
}

async function readPiece(abs: string, offset: number, source: 'claude' | 'codex', pieceBytes: number): Promise<TranscriptPieceBlock> {
  const handle = await fsPromises.open(abs, 'r');
  try {
    const { size } = await handle.stat();
    // One byte earlier than asked: whether a line ends there says if `offset` is the start of one.
    const from = Math.max(0, offset - 1);
    let bytes = shared && shared.length >= pieceBytes + 1 ? shared : (shared = Buffer.allocUnsafe(pieceBytes + 1));
    let filled = 0;
    let lastEnd = -1;
    const skip = offset - from;
    while (from + filled < size && lastEnd < 0) {
      if (filled === bytes.length) bytes = Buffer.concat([bytes], bytes.length * 2);
      const { bytesRead } = await handle.read(bytes, filled, Math.min(bytes.length - filled, size - from - filled), from + filled);
      if (bytesRead === 0) break;
      const searched = Math.max(skip, filled);
      filled += bytesRead;
      lastEnd = bytes.subarray(searched, filled).lastIndexOf(NEWLINE);
      if (lastEnd >= 0) lastEnd += searched;
    }
    const isAtEnd = from + filled >= size;
    let at = skip;
    // After a last line that had no line end yet, `offset` stands at that line end.
    const isCut = offset > 0 && filled > skip && bytes[0] !== NEWLINE && bytes[skip] !== NEWLINE;
    if (isCut) at = lastEnd < 0 ? filled : bytes.indexOf(NEWLINE, skip) + 1;

    const take = transcriptLinesBlock(source);
    const lines: string[] = [];
    const add = (line: Buffer) => { const kept = line.length > 0 ? take(line) : null; if (kept !== null) lines.push(kept, '\n'); };
    while (at <= lastEnd) {
      const end = bytes.indexOf(NEWLINE, at);
      add(bytes.subarray(at, end));
      at = end + 1;
    }
    if (isAtEnd && at < filled) {
      // A finished last line can lack its line end; one still being written is taken the next time.
      const last = bytes.subarray(at, filled);
      if (isJson(last)) {
        add(last);
        at = filled;
      }
    }
    const end = Math.max(offset, from + at);
    return { text: lines.join(''), next: isAtEnd ? null : end, end, isCut };
  } finally {
    await handle.close();
  }
}
