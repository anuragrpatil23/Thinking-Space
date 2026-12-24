import { getVaultFS, isCapacitorNative } from '@/services/lego_blocks/integrations/fsBlock'

/** From this size on, two copies of a document at once can end the app. */
export const LARGE_DOCUMENT_BYTES_ORCH = 24 * 1024 * 1024

/**
 * What to do about an open PDF or book that something wrote, asked of the disk before anything is read:
 * `no` for nothing, `compare` for reading it beside the open one, `let-go` for a large one that was replaced:
 * the open one goes first, so that never both are in memory (docs/contracts/IOS-MEMORY.md).
 * iCloud often only touches a file. Where a second reading is too dear, the same size is taken for the same file.
 */
export async function howToReopenOrch(path: string, open: { size: number; mtime?: number } | null): Promise<'no' | 'compare' | 'let-go'> {
  const { size, mtime } = await getVaultFS().stat(path)
  const isLarge = Math.max(size, open?.size ?? 0) >= LARGE_DOCUMENT_BYTES_ORCH
  if (open?.size === size && (isLarge || isCapacitorNative() || open.mtime === mtime)) return 'no'
  return isLarge ? 'let-go' : 'compare'
}
