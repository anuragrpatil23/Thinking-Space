import type { ComponentProps } from 'react'
import { PhoneFileRowBlock } from '@/components/lego_blocks/units/PhoneFileRowBlock'
import { PhoneListGroupBlock, PhoneListSectionHeaderBlock } from '@/components/lego_blocks/units/PhoneListBlock'
import { getParentPath } from '@/components/lego_blocks/units/VaultExplorerUtilsBlock'

const NO_WORDS: readonly string[] = []

/** The notes of the whole vault that were changed last, each with when and how it begins: at the top of the iPhone's files, and on the iPad while no file is open. */
export default function LatelyListBlock({ notes, rowProps, onOpenFile }: {
  notes: readonly { path: string; changedAt: number; excerpt: string }[]
  /** What a swipe and a hold on a row do; without it a row only opens. */
  rowProps?: (path: string) => Partial<ComponentProps<typeof PhoneFileRowBlock>>
  onOpenFile: (path: string) => void
}) {
  if (notes.length === 0) return null
  return (
    <>
      <PhoneListSectionHeaderBlock className="pt-2">Lately</PhoneListSectionHeaderBlock>
      <PhoneListGroupBlock>
        {notes.map(({ path, changedAt, excerpt }) => (
          <PhoneFileRowBlock key={path} {...rowProps?.(path)} path={path} line={{ changedAt, words: excerpt }} where={getParentPath(path).split('/').join(' › ')} tokens={NO_WORDS} onOpen={() => onOpenFile(path)} />
        ))}
      </PhoneListGroupBlock>
    </>
  )
}
