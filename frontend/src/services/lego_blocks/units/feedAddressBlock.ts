import { HAS_OWNER_FOLDER_BLOCK } from './hiddenSurfacesBlock'

/**
 * Where the Feed is, and one article in it. The app's own page is `/feed`; the owner's build
 * shows the Feed inside its F9 tab instead, with the notes and market views that go with it.
 * `hasOwnerFolder` is passed in so this can be tested.
 */
export function feedAddressBlock(itemId?: string | null, hasOwnerFolder: boolean = HAS_OWNER_FOLDER_BLOCK): string {
  const params = new URLSearchParams()
  if (hasOwnerFolder) params.set('subtab', 'feed')
  if (itemId) params.set('rss', itemId)
  const query = params.toString()
  return `${hasOwnerFolder ? '/webull' : '/feed'}${query ? `?${query}` : ''}`
}
