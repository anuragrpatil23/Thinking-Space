// What "changed" means when a file is written: what is on disk at the moment of the write is not, whole and to
// the byte, what the writer started from. Never a date or a size. One rule for every backend (docs/contracts/DURABILITY.md).

/** What has to stand under the name for a write to go on: this text (or these bytes), or with null nothing at all. Left out: whatever is there is replaced. */
export interface VaultWriteBaseBlock<T extends string | Uint8Array = string> { expected?: T | null }

/** The write was refused and the file is as it was. A file that is gone is not made again. */
export class VaultFileChangedError extends Error {
  readonly code = 'VAULT_FILE_CHANGED'
  constructor(readonly path: string, readonly isGone = false) {
    super(isGone ? 'This file is not there any more.' : 'This file changed since it was read.')
    this.name = 'VaultFileChangedError'
  }
}
