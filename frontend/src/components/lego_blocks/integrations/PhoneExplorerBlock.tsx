import type { PhoneFilesPlaceBlock } from '@/components/lego_blocks/hooks/shared/usePhoneFilesPlaceBlock'
import PhoneFilesBlock from '@/components/lego_blocks/integrations/PhoneFilesBlock'
import { FILES_PLACE_NAME_BLOCK } from '@/services/lego_blocks/units/appNameBlock'
import VaultExplorerBlock from '@/components/lego_blocks/integrations/VaultExplorerBlock'
import type { VaultExplorerBlockProps } from '@/components/lego_blocks/units/vaultExplorerPartsBlock'

/** The iPhone's list of files: one folder at a time, or everything in one tree. The three dots of each lead to the other. */
export default function PhoneExplorerBlock({ place, ...props }: VaultExplorerBlockProps & { place: PhoneFilesPlaceBlock }) {
  if (!place.wholeTree) return <PhoneFilesBlock place={place} actions={props} loadEntries={props.loadEntries} onOpenFile={props.onOpenFile} />
  return <VaultExplorerBlock {...props} phoneLargeTitle={FILES_PLACE_NAME_BLOCK} onByFolder={() => place.setWholeTree(false)} />
}
