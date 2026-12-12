/** FNV-1a 32-bit as 8 hex digits: fast, and stable enough to notice that a file
 *  changed under an open document. Not a fingerprint to store or trust. Text is
 *  hashed by UTF-16 unit and bytes by byte, so compare like with like. */
export function contentHashBlock(content: string | Uint8Array): string {
  let hash = 0x811c9dc5
  for (let i = 0; i < content.length; i++) {
    hash ^= typeof content === 'string' ? content.charCodeAt(i) : content[i]
    hash +=
      (hash << 1) +
      (hash << 4) +
      (hash << 7) +
      (hash << 8) +
      (hash << 24)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}
