import { lazy, Suspense, useState } from 'react'
import { SettingsGroupBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { SettingsOpenRowBlock } from '@/components/lego_blocks/units/SettingsRowPartsBlock'
import { useHiddenFoldersBlock } from '@/components/lego_blocks/hooks/units/useHiddenFoldersBlock'

const FoldersLeftOutDialogBlock = lazy(() => import('@/components/lego_blocks/integrations/FoldersLeftOutDialogBlock'))

/** Settings ▸ Folder and sync: the folders the person does not want to see, or that nobody looks for anything in, such as code or archives. */
export default function FoldersLeftOutSettingsBlock() {
  const [isOpen, setIsOpen] = useState(false)
  const { folders } = useHiddenFoldersBlock()
  return (
    <>
      <SettingsGroupBlock>
        <SettingsOpenRowBlock
          label="Folders to show"
          description={folders.length === 0 ? 'Choose which folders you see, and which ones search reads' : folders.length === 1 ? `${folders[0]} is hidden` : `${folders[0]} and ${folders.length - 1} more are hidden`}
          onOpen={() => setIsOpen(true)}
        />
      </SettingsGroupBlock>
      {isOpen && <Suspense fallback={null}><FoldersLeftOutDialogBlock onClose={() => setIsOpen(false)} /></Suspense>}
    </>
  )
}
