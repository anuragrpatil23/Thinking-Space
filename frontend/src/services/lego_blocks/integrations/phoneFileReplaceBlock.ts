import { atomicTempPathBlock } from '@/services/lego_blocks/units/atomicWriteNamingBlock'

interface PhoneFileBlock { path: string; directory?: unknown }

/**
 * Put `from` in the place of `to` on the phone, where a rename may refuse to
 * replace a file. The old file is then moved aside, never deleted first: if the
 * new one cannot take its place, the old one goes back. Throws when `from` did
 * not land; the caller may then delete it.
 */
export async function replacePhoneFileBlock(from: PhoneFileBlock, to: PhoneFileBlock): Promise<void> {
  const { Filesystem } = await import('@capacitor/filesystem')
  const move = (source: PhoneFileBlock, target: PhoneFileBlock) => Filesystem.rename({
    from: source.path,
    to: target.path,
    ...(to.directory ? { directory: to.directory } : {}),
  } as Parameters<typeof Filesystem.rename>[0])

  if (await move(from, to).then(() => true, () => false)) return
  const aside = { ...to, path: atomicTempPathBlock(to.path) }
  const moved = await move(to, aside).then(() => true, () => false)
  try {
    await move(from, to)
  } catch (error) {
    // Not even back: it stays aside under its own name with the old text in it.
    if (moved) await move(aside, to).catch(() => move(aside, to)).catch(() => undefined)
    throw error
  }
  if (moved) await Filesystem.deleteFile(aside as Parameters<typeof Filesystem.deleteFile>[0]).catch(() => undefined)
}
