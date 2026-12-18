import * as fsPromises from 'fs/promises';

/** About how much of a transcript one piece carries; a piece ends at the end of a line, so it can run past this. */
export const TRANSCRIPT_PIECE_BYTES = 8 * 1024 * 1024;

/**
 * One piece of a transcript, from byte `offset` to the end of the last whole line in the next ~8 MB, and where
 * the next piece starts (null at the end). Read piece by piece, a transcript is never held whole on either side:
 * a 350 MB one read whole was about 700 MB as a string here and again in the page (measured 2026-12-18).
 * A piece is cut just after a newline byte, which is never part of a longer UTF-8 character, so the pieces
 * joined are exactly the whole file's text. A line longer than a piece is read on until it ends.
 */
export async function readTranscriptPieceBlock(
  abs: string,
  offset: number,
  pieceBytes = TRANSCRIPT_PIECE_BYTES,
): Promise<{ text: string; next: number | null }> {
  if (!Number.isSafeInteger(offset) || offset < 0) throw new Error(`Bad transcript offset: ${offset}`);
  const handle = await fsPromises.open(abs, 'r');
  try {
    const { size } = await handle.stat();
    const parts: Buffer[] = [];
    let at = offset;
    while (at < size) {
      const want = Math.min(pieceBytes, size - at);
      const buffer = Buffer.alloc(want);
      const { bytesRead } = await handle.read(buffer, 0, want, at);
      if (bytesRead === 0) break;
      const got = buffer.subarray(0, bytesRead);
      const lineEnd = got.lastIndexOf(0x0a);
      if (lineEnd >= 0) {
        parts.push(got.subarray(0, lineEnd + 1));
        at += lineEnd + 1;
        return { text: Buffer.concat(parts).toString('utf-8'), next: at < size ? at : null };
      }
      parts.push(got);
      at += bytesRead;
    }
    return { text: Buffer.concat(parts).toString('utf-8'), next: null };
  } finally {
    await handle.close();
  }
}
