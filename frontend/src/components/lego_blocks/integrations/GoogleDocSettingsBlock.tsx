import { useEffect, useMemo, useState } from 'react'
import type { GoogleDocDescriptorBlock } from '@/components/lego_blocks/hooks/shared/useGoogleDocFileBlock'
import { GoogleDrivePickerBlock } from '@/components/lego_blocks/integrations/GoogleDrivePickerBlock'
import { InlineEditorBlock, preloadInlineEditorBlock } from '@/components/lego_blocks/units/ui/InlineEditorBlock'
import { cn } from '@/lib/utils'
import { parseGoogleDocFileIdBlock } from '@/services/lego_blocks/integrations/googleDocDocumentCodecBlock'
import { isGoogleDriveVaultOrch } from '@/services/orchestrators/googleDriveVaultOrch'

const FIELDS_BLOCK = [
  { key: 'fileId', label: 'Google file ID', placeholder: '1AbCdEf...' },
  { key: 'openUrl', label: 'Open URL (optional)', placeholder: 'https://docs.google.com/document/d/.../edit', inputMode: 'url' },
  { key: 'embedViewUrl', label: 'Embed view URL (optional)', placeholder: 'https://docs.google.com/document/d/.../preview', inputMode: 'url' },
  { key: 'embedEditUrl', label: 'Embed edit URL (optional)', placeholder: 'https://docs.google.com/document/d/.../edit?rm=minimal', inputMode: 'url' },
] as const

/** Which Google Doc a file of the vault stands for. */
export function GoogleDocSettingsBlock({ descriptor, onChange, isPhone }: {
  descriptor: GoogleDocDescriptorBlock
  onChange: (patch: Partial<GoogleDocDescriptorBlock>) => void
  isPhone: boolean
}) {
  /* In a vault that is itself in Google Drive the file already names its document. */
  const isDriveVault = useMemo(() => isGoogleDriveVaultOrch(), [])
  const [manual, setManual] = useState(!isDriveVault)
  const wide = isPhone ? 'col-span-1' : 'col-span-2'
  useEffect(() => { if (manual) preloadInlineEditorBlock() }, [manual])

  return (
    <div className={cn('grid gap-2 border-b border-border/40 bg-muted/25', isPhone ? 'grid-cols-1 px-4 py-3' : 'grid-cols-2 px-6 py-4')}>
      <GoogleDrivePickerBlock
        kind="doc"
        pageSize={isPhone ? 15 : 24}
        className={wide}
        manual={isDriveVault ? { shown: manual, onToggle: () => setManual((shown) => !shown) } : undefined}
        onPick={({ id, title, openUrl }) => onChange({ fileId: id, title, openUrl })}
      />
      {manual ? FIELDS_BLOCK.map((field) => (
        <label key={field.key} className="space-y-1 text-label leading-4 text-muted-foreground">
          <span className="font-medium text-foreground">{field.label}</span>
          <div className="flex h-9 w-full items-center rounded-md border border-border bg-background px-2 text-reading leading-5 text-foreground focus-within:border-ring">
            <InlineEditorBlock
              className="min-w-0 flex-1 overflow-hidden"
              value={descriptor[field.key] ?? ''}
              onChange={(value) => {
                /* An address names its document. */
                const fileId = field.key === 'openUrl' ? parseGoogleDocFileIdBlock(value) : null
                onChange({ [field.key]: value, ...(fileId ? { fileId } : {}) })
              }}
              placeholder={field.placeholder}
              inputMode={'inputMode' in field ? field.inputMode : undefined}
              markdown={false}
            />
          </div>
        </label>
      )) : (
        <div className={cn('text-label leading-4 text-muted-foreground', wide)}>
          This folder is in Google Drive. Manual IDs/URLs are hidden by default.
        </div>
      )}
    </div>
  )
}
