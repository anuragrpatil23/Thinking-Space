/** Opens a web page in the person's own browser. */
export function openOutsideBlock(url: string): void {
  if (window.electronAPI?.openExternal) void window.electronAPI.openExternal(url)
  else window.open(url, '_blank', 'noopener,noreferrer')
}
