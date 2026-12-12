import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { hierarchyToExcalidrawMd } from '@/services/lego_blocks/integrations/hierarchyExcalidrawBlock'
import { THINKING_ORGANIZER_DIR } from '@/services/lego_blocks/integrations/projectStorageBlock'
import type { NodeRecord } from '@/services/lego_blocks/integrations/dbBlock'

export { THINKING_ORGANIZER_DIR }

export function getVaultFsOrch() {
  return getVaultFS()
}

export function hierarchyToExcalidrawMdOrch(nodes: NodeRecord[]): string {
  return hierarchyToExcalidrawMd(nodes)
}
