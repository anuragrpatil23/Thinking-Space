import { describe, expect, it } from 'vitest'
import { cn } from '@/lib/utils'
// @ts-expect-error -- plain JS config
import tailwindConfig from '../tailwind.config.js'

// cn() (tailwind-merge) must know every named font size and shadow, or it
// reads `text-body` as a colour and drops it next to `text-muted-foreground`.
describe('cn() keeps the named styles', () => {
  const extend = (tailwindConfig as { theme: { extend: { fontSize: Record<string, unknown>; boxShadow: Record<string, unknown> } } }).theme.extend

  it.each(Object.keys(extend.fontSize))('text-%s survives a colour and replaces a size', (name) => {
    expect(cn(`text-${name}`, 'text-muted-foreground')).toBe(`text-${name} text-muted-foreground`)
    expect(cn('text-sm', `text-${name}`)).toBe(`text-${name}`)
  })

  it.each(Object.keys(extend.boxShadow))('shadow-%s replaces another shadow', (name) => {
    expect(cn('shadow-sm', `shadow-${name}`)).toBe(`shadow-${name}`)
  })
})
