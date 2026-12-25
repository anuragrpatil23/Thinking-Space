import { describe, expect, it } from 'vitest'
import {
  canStepNavigationBlock,
  emptyNavigationHistoryBlock,
  noteRecentVisitBlock,
  recordNavigationVisitBlock,
  replaceNavigationCurrentBlock,
  stepNavigationBlock,
  stepsToWhereCameFromBlock,
  type NavigationHistoryBlock,
} from '../src/services/lego_blocks/units/navigationHistoryBlock'

const visit = (routes: string[]): NavigationHistoryBlock =>
  routes.reduce((h, r) => recordNavigationVisitBlock(h, r), emptyNavigationHistoryBlock())

describe('navigationHistoryBlock', () => {
  it('knows the page a file was opened from, past the links followed since, and not when the list came first', () => {
    const steps = (...entries: string[]) => stepsToWhereCameFromBlock({ entries, index: entries.length - 1 })
    expect(steps('/', '/reading', '/files?file=a')).toBe(1)
    expect(steps('/reading', '/files?file=a', '/files?file=b')).toBe(2)
    expect(steps('/reading', '/files', '/files?file=a')).toBeNull()
    expect(steps('/files?file=a')).toBeNull()
  })

  it('records visits and ignores arriving where you already are', () => {
    const h = visit(['/a', '/b', '/b', '/c'])
    expect(h).toEqual({ entries: ['/a', '/b', '/c'], index: 2 })
  })

  it('steps back and forward, and stops at either end', () => {
    const h = visit(['/a', '/b', '/c'])
    const back = stepNavigationBlock(h, -1)!
    expect(back.route).toBe('/b')
    expect(stepNavigationBlock(back.history, 1)!.route).toBe('/c')
    expect(stepNavigationBlock(visit(['/a']), -1)).toBeNull()
    expect(stepNavigationBlock(h, 1)).toBeNull()
    expect(canStepNavigationBlock(emptyNavigationHistoryBlock(), -1)).toBe(false)
  })

  it('a new visit after going back drops the forward entries', () => {
    const back = stepNavigationBlock(visit(['/a', '/b', '/c']), -2)!.history
    expect(recordNavigationVisitBlock(back, '/d')).toEqual({ entries: ['/a', '/d'], index: 1 })
  })

  it('keeps at most the limit, dropping the oldest', () => {
    let h = emptyNavigationHistoryBlock()
    for (let i = 0; i < 5; i += 1) h = recordNavigationVisitBlock(h, `/p${i}`, 3)
    expect(h).toEqual({ entries: ['/p2', '/p3', '/p4'], index: 2 })
  })

  it('a redirect-only page is replaced by where it lands', () => {
    expect(visit(['/a', '/ai', '/ai/chat'])).toEqual({ entries: ['/a', '/ai/chat'], index: 1 })
  })

  it('a Back target that redirected is rewritten in place, merging duplicates', () => {
    const back = stepNavigationBlock(visit(['/a', '/x', '/b']), -1)!.history
    expect(replaceNavigationCurrentBlock(back, '/y')).toEqual({ entries: ['/a', '/y', '/b'], index: 1 })
    expect(replaceNavigationCurrentBlock(back, '/b')).toEqual({ entries: ['/a', '/b'], index: 1 })
    expect(replaceNavigationCurrentBlock(back, '/a')).toEqual({ entries: ['/a', '/b'], index: 0 })
  })

  it('keeps recent visits most-recent-first, each once, capped', () => {
    let recent: string[] = []
    for (const r of ['/a', '/b', '/a', '/c']) recent = noteRecentVisitBlock(recent, r, 2)
    expect(recent).toEqual(['/c', '/a'])
  })
})
