import type { PhoneFilesPlaceBlock } from '@/components/lego_blocks/hooks/shared/usePhoneFilesPlaceBlock'
import PhoneFilesBlock from '@/components/lego_blocks/integrations/PhoneFilesBlock'
import VaultExplorerBlock from '@/components/lego_blocks/integrations/VaultExplorerBlock'
import { phoneFilesViewEntriesBlock } from '@/components/lego_blocks/units/phoneFilesMenuBlock'
import OverflowMenuButtonBlock from '@/components/lego_blocks/units/ui/OverflowMenuButtonBlock'
import type { VaultExplorerBlockProps } from '@/components/lego_blocks/units/vaultExplorerPartsBlock'

/** The iPhone's list of files: one folder at a time, or everything in one tree. The three dots of each lead to the other. */
export default function PhoneExplorerBlock({ place, ...props }: VaultExplorerBlockProps & { place: PhoneFilesPlaceBlock }) {
  if (!place.wholeTree) return <PhoneFilesBlock place={place} actions={props} loadEntries={props.loadEntries} onOpenFile={props.onOpenFile} />
  return (
    <VaultExplorerBlock
      {...props}
      phoneLargeTitle="Explorer"
      phoneTitleTrailing={<OverflowMenuButtonBlock title="How the files are shown" className="ltm-touch-target" entries={phoneFilesViewEntriesBlock(true, place.setWholeTree)} />}
    />
  )
}
