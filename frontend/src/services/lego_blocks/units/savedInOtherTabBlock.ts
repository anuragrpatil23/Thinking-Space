// A browser tab tells the others what it saved. A browser cannot watch a folder, so
// without this a note open in two tabs kept its old text in the second. The desktop
// app needs none of it: the vault watcher tells every window (vaultExternalChangeBlock).

let channel: BroadcastChannel | null = null
const open = () => (channel ??= new BroadcastChannel('ltm-vault-sync'))

/** `path` is as in the vault. A tab never hears itself. */
export function tellOtherTabsSavedBlock(path: string): void {
  open().postMessage(path)
}

export function onSavedInOtherTabBlock(handler: (path: string) => void): () => void {
  const listener = ({ data }: MessageEvent<unknown>) => { if (typeof data === 'string') handler(data) }
  const heard = open()
  heard.addEventListener('message', listener)
  return () => heard.removeEventListener('message', listener)
}
