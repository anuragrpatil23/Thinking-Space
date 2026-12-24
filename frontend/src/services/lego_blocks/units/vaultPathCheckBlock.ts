// The check every VaultFS makes of a path before it is used: an early, clear error.
// In the desktop app the boundary is the guard in main (docs/contracts/SECURITY.md).

import { logWarn } from '@/services/lego_blocks/units/debugLogBlock'
import { isLinkedDocumentPathBlock } from '@/services/lego_blocks/units/linkedDocumentPathBlock'

function normalizeVaultPathForValidationBlock(path: string): string {
  return String(path || '')
    .replace(/\\/g, '/')
    .replace(/^\/+|\/+$/g, '')
    .trim()
}

const warnedInvalidVaultPathKeysBlock = new Set<string>()

function invalidVaultPathReasonBlock(path: string, options?: { allowEmpty?: boolean }): string | null {
  const normalized = normalizeVaultPathForValidationBlock(path)
  if (!normalized) return options?.allowEmpty ? null : 'empty path'
  if (normalized === '.md') return `invalid normalized path "${normalized}"`
  // A linked folder is never a vault path. Its reads are routed before this check, so whatever
  // arrives here is a write, a listing or a platform with no linked folders, and is refused.
  if (isLinkedDocumentPathBlock(normalized)) return 'linked folders are read-only and are not vault paths'

  const segments = normalized.split('/').filter(Boolean)
  if (segments.some(segment => segment.trim() === '' || segment.trim() === '.')) return 'contains invalid empty path segment'

  // '?' segments/filenames are legitimate user data on disk; the iOS Filesystem
  // plugin previously mis-parsed them as URL queries, but CapacitorVaultFS now
  // percent-encodes them in resolve(). Don't reject — let them through.
  return null
}

function warnRejectedVaultPathBlock(op: string, path: string, reason: string): void {
  const key = `${op}::${path}::${reason}`
  if (warnedInvalidVaultPathKeysBlock.has(key)) return
  warnedInvalidVaultPathKeysBlock.add(key)
  logWarn(
    `Rejected invalid vault path before filesystem call`,
    `op=${op} path=${path} reason=${reason}`,
    'fsBlock',
  )
}

export function assertValidVaultPathBlock(op: string, path: string, options?: { allowEmpty?: boolean }): string {
  const reason = invalidVaultPathReasonBlock(path, options)
  if (!reason) return path
  warnRejectedVaultPathBlock(op, path, reason)
  throw new Error(`Rejected invalid vault path for ${op}: ${path} (${reason})`)
}

export function isValidVaultPathBlock(path: string, options?: { allowEmpty?: boolean }): boolean {
  const reason = invalidVaultPathReasonBlock(path, options)
  if (!reason) return true
  warnRejectedVaultPathBlock('exists', path, reason)
  return false
}

export function vaultPathOrNullBlock(op: string, path: string, options?: { allowEmpty?: boolean }): string | null {
  const reason = invalidVaultPathReasonBlock(path, options)
  if (reason) {
    warnRejectedVaultPathBlock(op, path, reason)
    return null
  }
  return path
}
