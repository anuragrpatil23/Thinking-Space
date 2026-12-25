import { useCallback, useRef, useState, type RefObject } from 'react'
import { Contrast } from 'lucide-react'
import { setScienceLookBlock, useScienceLookBlock, type ScienceLookBlock } from '@/components/lego_blocks/hooks/units/useScienceLookBlock'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import ContextMenuBlock, { type ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import { SCIENCE_ROUND_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/ScienceHeadBlock'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { copyChartPictureBlock } from '@/services/lego_blocks/units/chartPictureBlock'
import { copyTextToClipboardBlock } from '@/services/lego_blocks/units/clipboardBlock'
import { showTabErrorNoticeBlock, showTabNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'

export interface ScienceNumbersBlock { headings: readonly string[]; rows: ReadonlyArray<ReadonlyArray<string | number | null>> }

const LOOKS: Array<{ key: ScienceLookBlock; label: string }> = [{ key: 'plain', label: 'Plain' }, { key: 'paper', label: 'Graph paper' }, { key: 'night', label: 'Night' }]

const copied = (what: Promise<void>, words: string) => { void what.then(() => showTabNoticeBlock({ text: words, tone: 'good' })).catch((error: unknown) => showTabErrorNoticeBlock('It could not be copied', error)) }

/** The two round buttons every scientific chart has: what it is drawn on, and copying its picture or its numbers. */
export function ScienceToolsBlock({ box, title, subtitle, numbers, noPicture }: {
  /** What the picture is drawn in. */
  box: RefObject<HTMLElement | null>
  /** Written over the copied picture. */
  title?: string
  subtitle?: string
  /** Everything drawn, as a table: worked out only when asked for. */
  numbers: () => ScienceNumbersBlock
  /** Why there is no picture to copy just now. */
  noPicture?: string
}) {
  const look = useScienceLookBlock()
  const [menu, setMenu] = useState<'look' | 'copy' | null>(null)
  const lookButton = useRef<HTMLButtonElement>(null)
  const copyButton = useRef<HTMLButtonElement>(null)
  const close = useCallback(() => setMenu(null), [])
  const entries: ContextMenuEntryBlock[] = menu === 'look'
    ? LOOKS.map(one => ({ key: one.key, label: one.label, checked: one.key === look, onClick: () => setScienceLookBlock(one.key) }))
    : [
        { key: 'picture', label: 'Copy the picture', disabled: Boolean(noPicture), onClick: () => { const drawn = box.current?.querySelector('svg'); if (drawn) copied(copyChartPictureBlock(drawn, title, subtitle), 'Picture copied') } },
        ...(noPicture ? [{ key: 'why', kind: 'note' as const, text: noPicture }] : []),
        { key: 'numbers', label: 'Copy the numbers', onClick: () => { const { headings, rows } = numbers(); copied(copyTextToClipboardBlock([headings, ...rows].map(row => row.map(cell => cell ?? '').join('\t')).join('\n')), 'Numbers copied') } },
      ]
  return (
    <>
      <IconButtonBlock ref={lookButton} icon={Contrast} label="Drawn on" aria-haspopup="menu" aria-expanded={menu === 'look'} onClick={() => setMenu(now => (now === 'look' ? null : 'look'))} className={SCIENCE_ROUND_CLASS_BLOCK} />
      <IconButtonBlock ref={copyButton} icon={APP_ICONS.copy} label="Copy" aria-haspopup="menu" aria-expanded={menu === 'copy'} onClick={() => setMenu(now => (now === 'copy' ? null : 'copy'))} className={SCIENCE_ROUND_CLASS_BLOCK} />
      {menu && <ContextMenuBlock entries={entries} position={menu === 'look' ? lookButton : copyButton} align="end" onClose={close} />}
    </>
  )
}
