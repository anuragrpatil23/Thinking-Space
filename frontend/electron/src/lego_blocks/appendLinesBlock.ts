import * as fs from 'fs';
import * as path from 'path';

/**
 * Adds whole lines to a log with a line per record. When the last write was cut
 * off, the file ends in half a line: what is added next starts on a line of its
 * own, so that only the half one is lost and never the new one with it.
 */
export function appendLinesSyncBlock(file: string, lines: string[]): void {
  if (lines.length === 0) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, `${endsInHalfALine(file) ? '\n' : ''}${lines.join('\n')}\n`);
}

function endsInHalfALine(file: string): boolean {
  let fd: number;
  try {
    fd = fs.openSync(file, 'r');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
    throw error;
  }
  try {
    const { size } = fs.fstatSync(fd);
    if (size === 0) return false;
    const last = Buffer.alloc(1);
    fs.readSync(fd, last, 0, 1, size - 1);
    return last[0] !== 0x0a;
  } finally {
    fs.closeSync(fd);
  }
}
