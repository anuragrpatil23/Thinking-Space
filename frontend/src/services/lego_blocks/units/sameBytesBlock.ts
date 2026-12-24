/** Whether two files hold the same: one that was only touched, or written again as it was, need not be opened again. */
export function sameBytesBlock(a: Uint8Array, b: Uint8Array): boolean {
  if (a.byteLength !== b.byteLength) return false
  for (let at = 0; at < a.length; at += 1) if (a[at] !== b[at]) return false
  return true
}
