import { useRef, useSyncExternalStore } from 'react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { cn } from '@/lib/utils'

/** The iPhone's shell says it again with the safe areas, whenever VoiceOver goes on or off (AppDelegate.swift, `seeingSettings`). */
const TOLD = 'ltm-safe-area'
const follow = (changed: () => void) => {
  window.addEventListener(TOLD, changed)
  return () => window.removeEventListener(TOLD, changed)
}
const isOn = () => document.documentElement.dataset.ltmVoiceover === 'true'

/** A row by its name, where its data has one in words. */
export const heldRowNameBlock = (row: unknown, key: string): string => {
  const name = (row as Record<string, unknown>)[key]
  return typeof name === 'string' && name ? name : 'this row'
}

/**
 * What a finger held still opens (`useHoldForMenuBlock`), as a button, only while VoiceOver is on: a web page can
 * give VoiceOver no second action on a thing. Put it inside what is held: it sends the same event a hold sends, from
 * where it stands. Where it cannot be inside (a button), `on` finds the thing from this one.
 */
export function HoldActionsBlock({ of, on, className }: { of: string; on?: (me: HTMLElement) => Element | null | undefined; className?: string }) {
  const isThere = useSyncExternalStore(follow, isOn, () => false)
  const me = useRef<HTMLButtonElement>(null)
  if (!isThere) return null
  return (
    <Button
      ref={me}
      type="button"
      square
      size="sm"
      aria-label={`Actions: ${of}`}
      aria-haspopup="menu"
      className={cn('shrink-0', className)}
      onPointerDown={event => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation()
        const held = on ? on(event.currentTarget) : event.currentTarget
        const box = held?.getBoundingClientRect()
        if (held && box) held.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: box.left + box.width / 2, clientY: box.top + box.height / 2, button: 2 }))
      }}
    >
      <APP_ICONS.more aria-hidden />
    </Button>
  )
}
