import { useEffect, useId, useRef, type CSSProperties, type ReactNode } from 'react'
import { InputBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'
import { FieldBlock } from '@/components/lego_blocks/units/ui/FieldsBlock'

/**
 * An amount set by feel: how much one thing counts against another, how strong, how large.
 * An exact number is typed, in a NumberFieldBlock.
 *
 * `onChange` comes with every move, for what the page shows meanwhile; `onDone` once it is let go
 * (and after each arrow key), which is when to save.
 */
export function SliderFieldBlock({ label, ariaLabel, hint, value, onChange, onDone, min = 0, max = 100, step = 1, ends, says, className }: {
  label?: string
  /** What it sets, when no `label` is shown. */
  ariaLabel?: string
  hint?: ReactNode
  value: number
  onChange: (next: number) => void
  onDone?: (next: number) => void
  min?: number
  max?: number
  step?: number
  /** What each end stands for, under the track. With two of them it weighs one against the other, and no part of it is filled. */
  ends?: [ReactNode, ReactNode]
  /** The value in words, for a screen reader: "Price 70%, weight 30%". */
  says?: string
  className?: string
}) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const done = useRef(onDone)
  done.current = onDone
  // React's onChange is the browser's `input`, which comes with every move; the browser's own `change` is the letting go.
  useEffect(() => {
    const track = input.current
    const letGo = () => { if (track) done.current?.(Number(track.value)) }
    track?.addEventListener('change', letGo)
    return () => track?.removeEventListener('change', letGo)
  }, [])
  const fill = ends || max <= min ? 0 : ((value - min) / (max - min)) * 100
  return (
    <FieldBlock label={label} hint={hint} htmlFor={id} className={className}>
      <InputBlock
        ref={input}
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={event => onChange(Number(event.target.value))}
        style={{ '--range-fill': `${fill}%` } as CSSProperties}
        className="w-full"
        aria-label={label ? undefined : ariaLabel}
        aria-valuetext={says}
      />
      {ends && <div className="flex justify-between gap-3 text-label tabular-nums text-muted-foreground"><span>{ends[0]}</span><span className="text-right">{ends[1]}</span></div>}
    </FieldBlock>
  )
}
