// Windows writes folders with `\`; inside the app a vault path always has `/`, on every computer. A path is
// turned where it comes in from main (`electronVaultFsBlock`, `vaultExternalChangeBlock`), and nowhere else.
// On a Mac a `\` is an ordinary letter of a name, so this asks what kind of folder the vault is in first.

/** `C:\Notes`, `C:/Notes` or `\\server\notes`. */
export const isWindowsFolderBlock = (folder: string): boolean => /^([A-Za-z]:([\\/]|$)|\\\\)/.test(folder)

/** `path`, as a computer that has its vault in `vaultRoot` wrote it, with the app's slashes. */
export function withAppSlashesBlock(path: string, vaultRoot: string): string {
  return isWindowsFolderBlock(vaultRoot) ? path.replace(/\\/g, '/') : path
}
