/** A folder's path short enough for one line: `~/…/Notes`. The folder's own name is never cut. */
export function shortFolderPathBlock(path: string): string {
  const clean = path.replace(/[\\/]+$/, '')
  const home = /^(?:\/(?:Users|home)|[A-Za-z]:\\Users)[\\/][^\\/]+/.exec(clean)?.[0]
  const parts = clean.slice(home?.length ?? 0).split(/[\\/]/).filter(Boolean)
  if (parts.length === 0) return home ? '~' : path
  const start = home ? '~/' : /^[\\/]/.test(clean) ? '/' : ''
  return `${start}${parts.length > 1 ? '…/' : ''}${parts[parts.length - 1]}`
}
