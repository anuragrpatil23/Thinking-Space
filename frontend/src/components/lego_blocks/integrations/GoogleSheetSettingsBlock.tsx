import InlineEditorBlock from '@/components/lego_blocks/units/ui/InlineEditorBlock'
import type { TableDocumentBlock as TableDocumentModelBlock } from '@/services/lego_blocks/units/tableDocumentSchemaBlock'

type GoogleSheetBlock = NonNullable<TableDocumentModelBlock['google']>

const FIELDS_BLOCK = [
  { key: 'spreadsheetId', label: 'Spreadsheet ID' },
  { key: 'openUrl', label: 'Open URL (optional)', inputMode: 'url' },
  { key: 'sheetName', label: 'Sheet name' },
  { key: 'range', label: 'Range (optional, e.g. Sheet1!A1:Z200)' },
] as const

/** Which Google Sheet a file of the vault stands for. */
export function GoogleSheetSettingsBlock({ google, onChange }: {
  google: GoogleSheetBlock | undefined
  onChange: (patch: Partial<GoogleSheetBlock>) => void
}) {
  return (
    <div className="border-b border-border/40 bg-muted/10 px-5 py-2.5">
      <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
        {FIELDS_BLOCK.map((field) => (
          <InlineEditorBlock
            key={field.key}
            className="overflow-hidden rounded border border-border/70 bg-background px-2 py-1.5 text-label leading-4 focus-within:border-ring"
            placeholder={field.label}
            ariaLabel={field.label}
            markdown={false}
            inputMode={'inputMode' in field ? field.inputMode : undefined}
            value={google?.[field.key] || ''}
            onChange={(next) => onChange({ [field.key]: next })}
          />
        ))}
      </div>
    </div>
  )
}
