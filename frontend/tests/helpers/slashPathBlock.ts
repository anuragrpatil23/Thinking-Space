import nodePath from 'node:path'

/** The way from one folder to a file with `/` between its parts, also on Windows, where the computer writes `\`: what a test compares with. */
export const slashPathBlock = (from: string, to: string, path: Pick<typeof nodePath, 'relative' | 'sep'> = nodePath): string =>
  path.relative(from, to).split(path.sep).join('/')
