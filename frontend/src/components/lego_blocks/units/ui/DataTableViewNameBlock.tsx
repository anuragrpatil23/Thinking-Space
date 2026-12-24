import { useState } from 'react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { InputBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'
import { PopoverBlock } from '@/components/lego_blocks/units/ui/PopoverBlock'

/** Asks what a kept view is called. The words offered are selected, so typing takes their place. */
export function DataTableViewNameBlock({ anchor, name, action, onName, onClose }: {
  anchor: Element
  /** Its name, or a first guess. */
  name: string
  action: string
  onName: (name: string) => void
  onClose: () => void
}) {
  const [words, setWords] = useState(name)
  const said = words.trim()
  return (
    <PopoverBlock anchor={anchor} onClose={onClose} label="Name of the view" width={280} focusIn="never" className="rounded-control p-2">
      <form className="flex items-center gap-2" onSubmit={(event) => { event.preventDefault(); if (said) { onName(said); onClose() } }}>
        <InputBlock autoFocus maxLength={40} aria-label="Name of the view" placeholder="Name" value={words} onFocus={event => event.currentTarget.select()} onChange={event => setWords(event.target.value)} className="min-w-0 flex-1" />
        <Button type="submit" size="sm" disabled={!said}>{action}</Button>
      </form>
    </PopoverBlock>
  )
}
