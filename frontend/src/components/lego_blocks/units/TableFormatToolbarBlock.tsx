import * as Toolbar from '@radix-ui/react-toolbar'
import { AlignCenter, AlignLeft, AlignRight, Bold, Italic, Underline, type LucideIcon } from 'lucide-react'
import { InputBlock, NativeSelectBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { cssColourForPickerBlock } from '@/services/lego_blocks/units/tableCellLookBlock'
import type { TableCellFormatBlock } from '@/services/lego_blocks/units/tableDocumentSchemaBlock'

const STYLES_BLOCK = [
  { key: 'bold', label: 'Bold', icon: Bold },
  { key: 'italic', label: 'Italic', icon: Italic },
  { key: 'underline', label: 'Underline', icon: Underline },
] as const
const ALIGNMENTS_BLOCK = [
  { key: 'left', label: 'Left', icon: AlignLeft },
  { key: 'center', label: 'Center', icon: AlignCenter },
  { key: 'right', label: 'Right', icon: AlignRight },
] as const
const NUMBERS_BLOCK = ['general', 'number', 'currency', 'percent', 'date', 'text'] as const

/** How the chosen cells look. */
export function TableFormatToolbarBlock({ format, disabled, onChange }: {
  /** Of the first chosen cell. */
  format: TableCellFormatBlock
  /** The kind of file keeps no looks. */
  disabled: boolean
  /** Given each chosen cell's own format. */
  onChange: (updater: (format: TableCellFormatBlock | undefined) => TableCellFormatBlock) => void
}) {
  const set = (patch: TableCellFormatBlock) => onChange((before) => ({ ...before, ...patch }))
  const button = (label: string, Icon: LucideIcon, on: boolean, onClick: () => void) => (
    <Toolbar.Button key={label} asChild disabled={disabled} onClick={onClick}>
      <Button type="button" size="sm" square aria-label={label} title={label} on={on}><Icon /></Button>
    </Toolbar.Button>
  )
  const colour = (label: string, key: 'textColor' | 'backgroundColor', shown: string) => (
    <label className="inline-flex items-center gap-1 h-7 rounded-control border border-input bg-card px-2 text-label">
      {label}
      <InputBlock type="color" value={shown} onChange={(event) => set({ [key]: event.target.value })} disabled={disabled} />
    </label>
  )

  return (
    <Toolbar.Root aria-label="Table formatting toolbar" className="border-b border-border/40 bg-background px-5 py-2.5">
      <div className="flex flex-wrap items-center gap-2">
        {STYLES_BLOCK.map(({ key, label, icon }) => button(label, icon, !!format[key], () => onChange((before) => ({ ...before, [key]: !before?.[key] }))))}
        <Toolbar.Separator className="h-6 w-px bg-border/70" />
        {ALIGNMENTS_BLOCK.map(({ key, label, icon }) => button(label, icon, format.align === key, () => set({ align: key })))}
        <Toolbar.Separator className="h-6 w-px bg-border/70" />
        {colour('Text', 'textColor', cssColourForPickerBlock(format.textColor))}
        {colour('Fill', 'backgroundColor', cssColourForPickerBlock(format.backgroundColor, '#ffffff'))}
        <NativeSelectBlock
          controlSize="sm"
          value={format.numberFormat || 'general'}
          onChange={(event) => set({ numberFormat: event.target.value as TableCellFormatBlock['numberFormat'] })}
          disabled={disabled}
        >
          {NUMBERS_BLOCK.map((key) => <option key={key} value={key}>{key[0].toUpperCase() + key.slice(1)}</option>)}
        </NativeSelectBlock>
      </div>
      {disabled && (
        <div className="mt-2 text-label leading-4 text-muted-foreground">
          Cell formatting is saved to XLSX files. CSV/TSV do not support persistent cell styles in Excel.
        </div>
      )}
    </Toolbar.Root>
  )
}
