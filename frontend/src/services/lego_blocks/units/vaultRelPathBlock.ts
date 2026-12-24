// Vault-relative path strings: the one spelling of "clean this path up" and of
// "what is this path called now that a folder above it moved". Pure text work;
// nothing here checks that a path is safe to open (vaultPathGuardBlock in main
// does that).
//
// It does not trim spaces, drop a leading `./` or resolve `..`. A caller that
// needs one of those does it itself, so the difference stays visible there.

/** Forward slashes only, and none at either end. */
export function normalizeVaultRelPathBlock(path: string): string {
  return path.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
}

/** `path` after `sourcePath` (a file, or a folder above it) became
 *  `targetPath`. A path outside `sourcePath` comes back unchanged. */
export function remapPathAfterMoveBlock(path: string, sourcePath: string, targetPath: string): string {
  if (path === sourcePath) return targetPath
  if (!path.startsWith(`${sourcePath}/`)) return path
  const suffix = path.slice(sourcePath.length + 1)
  return suffix ? `${targetPath}/${suffix}` : targetPath
}

/** `path` is `maybeParent`, or somewhere under it. */
export function isSameOrChildPathBlock(path: string, maybeParent: string): boolean {
  if (!path || !maybeParent) return false
  return path === maybeParent || path.startsWith(`${maybeParent}/`)
}
