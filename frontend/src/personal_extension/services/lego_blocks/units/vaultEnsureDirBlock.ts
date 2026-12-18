import type { VaultFS } from '@/services/lego_blocks/integrations/fsBlock'

/** Makes a folder, saying nothing when it is already there. */
export async function ensureDirBlock(fs: VaultFS, path: string): Promise<void> {
  try {
    await fs.mkdir(path || '.')
  } catch {
    // Folder may already exist depending on runtime implementation.
  }
}
