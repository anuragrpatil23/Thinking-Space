import { readDefaultProviderBlock } from '@/services/lego_blocks/integrations/intelligence/providerRegistryBlock'
import { STORAGE_KEYS, getJsonStorageItem, setJsonStorageItem } from '@/services/lego_blocks/units/storageKeyBlock'

// Whether an AI reads the feed alongside the person (Settings, AI, "Article
// points and story cards"). The reading itself is rssAiReadOrch.ts.

export interface FeedAiReaderSettingsBlock {
  on: boolean
}

const listeners = new Set<() => void>()

/**
 * Unset: on when the app's default is the local model, otherwise off, so
 * tokens are never spent unasked. (Earlier versions stored a provider of their
 * own; anything but 'off' there means on.)
 */
export function readFeedAiReaderBlock(): FeedAiReaderSettingsBlock {
  const stored = getJsonStorageItem<{ on?: boolean; provider?: string }>(STORAGE_KEYS.feedAiReader, {})
  if (typeof stored.on === 'boolean') return { on: stored.on }
  if (stored.provider) return { on: stored.provider !== 'off' }
  return { on: readDefaultProviderBlock() === 'openai-compat' }
}

export function writeFeedAiReaderBlock(next: FeedAiReaderSettingsBlock): void {
  setJsonStorageItem(STORAGE_KEYS.feedAiReader, next)
  for (const listener of listeners) listener()
}

export function subscribeFeedAiReaderBlock(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
