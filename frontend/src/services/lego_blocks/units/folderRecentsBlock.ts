import { normalizeSegmentsBlock } from '@/services/lego_blocks/units/noteDestinationsBlock'

/** Puts a folder first in a list of recent ones, kept on this device under `storageKey`. */
export function addRecentFolderBlock(
  storageKey: string,
  segments: string[],
  max: number = 10,
) {
  const raw = localStorage.getItem(storageKey)
  let recents: string[][] = raw ? JSON.parse(raw) : []
  const path = normalizeSegmentsBlock(segments).join('/')
  recents = recents.filter(r => normalizeSegmentsBlock(r).join('/') !== path)
  recents.unshift(normalizeSegmentsBlock(segments))
  if (recents.length > max) recents = recents.slice(0, max)
  localStorage.setItem(storageKey, JSON.stringify(recents))
  window.dispatchEvent(new CustomEvent('folder-recents-updated', { detail: storageKey }))
}
