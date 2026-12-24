import { useState } from 'react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { DialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'
import { InlineEditorBlock } from '@/components/lego_blocks/units/ui/InlineEditorBlock'

/** Asks for a web address, for a new link in the explorer. An empty answer is a cancel. */
export default function LinkUrlPromptBlock({
  onSubmit,
  onCancel,
}: {
  onSubmit: (url: string) => void
  onCancel: () => void
}) {
  const [value, setValue] = useState('')

  const handleSubmit = () => {
    const trimmed = value.trim()
    if (trimmed) onSubmit(trimmed)
    else onCancel()
  }

  return (
    <DialogBlock
      title="Add link"
      width={384}
      onClose={onCancel}
      footer={(
        <>
          <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
          <Button type="button" onClick={handleSubmit} disabled={!value.trim()}>Add</Button>
        </>
      )}
    >
      <div className="flex h-9 w-full items-center rounded-md border border-input bg-muted/40 px-3 text-reading leading-5 focus-within:border-ring">
        <InlineEditorBlock
          className="min-w-0 flex-1 overflow-hidden"
          value={value}
          onChange={setValue}
          onCommit={handleSubmit}
          onCancel={onCancel}
          autoFocus
          markdown={false}
          inputMode="url"
          placeholder="https://example.com"
          ariaLabel="Link URL"
        />
      </div>
    </DialogBlock>
  )
}
