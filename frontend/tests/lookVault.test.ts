// The made-up vault of `npm run look` and `look:ios` is made at any hour: before the working day it went on for ever.
import { expect, it } from 'vitest'
// @ts-expect-error a script without types
import { makeAiActivityCache } from '../scripts/look/aiActivityFixture.mjs'

it.each(['00:05', '07:59', '08:01', '09:00'])('has sessions, and none later than now, at %s', (hour) => {
  const end = new Date(`2026-12-25T${hour}:00`)
  const { rows } = makeAiActivityCache({ days: 3, perDay: 14, end }) as { rows: { endedIso: string }[] }
  expect(rows.length).toBeGreaterThan(10)
  expect(rows.every(row => Date.parse(row.endedIso) <= end.getTime())).toBe(true)
}, 5000)
