import { cleanAiKeysDocBlock, createAiKeysBlock, type AiKeysBlock } from '../../../../electron/src/lego_blocks/aiKeysCoreBlock'
import { readKeychainBlock, writeKeychainBlock } from '@/services/lego_blocks/units/keychainBlock'

/**
 * The AI keys on the iPhone and iPad. There is no main process there, so this page
 * runs the same rules as the Mac's main does, over the Keychain, and reads a key
 * only to sign the request it is for. Loaded on those devices only.
 */
export function createKeychainAiKeysBlock(): AiKeysBlock {
  return createAiKeysBlock({
    store: {
      // No setAside: a Keychain that cannot be read is locked, not broken, and answers later.
      async read() {
        const saved = await readKeychainBlock('ai-keys')
        if (saved === null) return null
        try {
          return cleanAiKeysDocBlock(JSON.parse(saved))
        } catch {
          throw new Error('The saved AI keys could not be read.')
        }
      },
      write: doc => writeKeychainBlock('ai-keys', JSON.stringify(doc)),
    },
    fetch: (url, init) => fetch(url, init),
    fromPage: true,
  })
}
