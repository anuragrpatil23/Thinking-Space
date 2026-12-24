import { changeFileBlock } from '@/services/lego_blocks/integrations/changeFileBlock'
import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { readIfThereBlock } from '@/services/lego_blocks/integrations/readIfThereBlock'
import { keepUnknownBlock } from '@/services/lego_blocks/units/keepUnknownBlock'

export interface KeptFileBlock<T> {
  /** Null when there is no such file yet. Throws when it is there and cannot be read. */
  load: () => Promise<T | null>
  /** Changes it as it is now, after every change before it (`changeFileBlock`), and gives what was saved. The value given is the caller's to change. */
  change: (change: (now: T | null) => T) => Promise<T>
}

/**
 * One JSON file, read by `read` (the app's own reader) and changed with everything in it that `read` does not
 * understand still there. `lift` puts an earlier form of the file into the form of today, or refuses it.
 */
export function keptFileBlock<T>(path: string, read: (raw: unknown) => T, lift: (raw: unknown) => unknown = raw => raw): KeptFileBlock<T> {
  const parse = (text: string): unknown => (text.trim() ? lift(JSON.parse(text)) : null)
  return {
    async load() {
      const text = await readIfThereBlock(getVaultFS(), path)
      return text === null ? null : read(parse(text))
    },
    async change(change) {
      let saved!: T
      await changeFileBlock(path, (text) => {
        saved = change(text === null ? null : read(parse(text)))
        // Parsed again: `change` may have changed what it was given in place.
        const raw = text === null ? null : parse(text)
        return `${JSON.stringify(raw === null ? saved : keepUnknownBlock(raw, read(raw), saved), null, 2)}\n`
      })
      return saved
    },
  }
}
