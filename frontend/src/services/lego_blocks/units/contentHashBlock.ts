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

/**
 * A short mark of a list of texts, the same whatever their order: to see that one of thousands came, went or
 * changed, without keeping them. Each text gives 64 bits, and they are added up.
 */
export function listMarkBlock(texts: readonly string[]): string {
  let [low, high] = [0, 0]
  for (const text of texts) {
    let [a, b] = [0xdeadbeef, 0x41c6ce57]
    for (let i = 0; i < text.length; i++) {
      const unit = text.charCodeAt(i)
      a = Math.imul(a ^ unit, 2654435761)
      b = Math.imul(b ^ unit, 1597334677)
    }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
    low = (low + (a >>> 0)) >>> 0
    high = (high + (b >>> 0)) >>> 0
  }
  return `${texts.length}-${high.toString(36)}-${low.toString(36)}`
}
