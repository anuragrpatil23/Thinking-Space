import { describe, expect, it } from 'vitest'
import type { ScheduleSpecBlock } from '@/services/lego_blocks/integrations/schedulesBlock'
import { newScheduleFormBlock, scheduleFormOfBlock, scheduleFormProblemBlock, scheduleOfFormBlock } from '@/services/lego_blocks/units/scheduleFormStateBlock'

const spec = (more: Partial<ScheduleSpecBlock>): ScheduleSpecBlock => ({
  key: 'water-garden', label: 'com.thinkingspace.water-garden', title: 'Water the garden', description: 'Every morning', enabled: true,
  schedule: { kind: 'interval', seconds: 60 }, execution: { kind: 'shell', command: '/bin/echo', args: ['a', 'b c'], cwd: null },
  managedBy: 'thinking-space', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', ...more,
})

describe('the schedule form', () => {
  it.each<[string, Partial<ScheduleSpecBlock>]>([
    ['times on chosen days', { schedule: { kind: 'calendar', entries: [{ hour: 7, minute: 0, weekday: 1 }, { hour: 7, minute: 0, weekday: 3 }, { hour: 19, minute: 30, weekday: 1 }, { hour: 19, minute: 30, weekday: 3 }] } }],
    ['times every day', { schedule: { kind: 'calendar', entries: [{ hour: 7, minute: 0 }] } }],
    ['an interval', {}],
    ['a window', { schedule: { kind: 'window', start: { hour: 9, minute: 5 }, stop: { hour: 17, minute: 0 }, weekdays: [1, 5] } }],
    ['a time with days of its own', { schedule: { kind: 'calendar', entries: [{ hour: 7, minute: 0, weekday: 1 }, { hour: 19, minute: 30, weekday: 6 }] } }],
    ['a script of several lines', { execution: { kind: 'shell', command: '/bin/zsh', args: ['-c', 'cd /garden\n  ./water.sh', ''], cwd: null } }],
    ['a command with settings', { execution: { kind: 'shell', command: '/bin/echo', args: [], cwd: null, env: { PLANT: 'fern' } } }],
    ['a session answered from Telegram', { execution: { kind: 'claude-code', prompt: 'Look', cwd: '/garden', session: { mode: 'new', id: null }, model: null, skipPermissions: false, claudeBinary: null, telegramConversation: true } }],
    ['one with a label and a keeper of its own', { label: 'org.garden.water', managedBy: 'external' }],
    ['a Claude Code session resumed', { execution: { kind: 'claude-code', prompt: 'Look at the plants', cwd: '/garden', session: { mode: 'resume', id: 'abc' }, model: 'opus', skipPermissions: true, claudeBinary: null } }],
  ])('opened and saved again, %s is the same schedule', (_name, more) => {
    const saved = spec(more)
    const form = scheduleFormOfBlock(saved)
    expect(scheduleFormProblemBlock(form)).toBeNull()
    expect(scheduleOfFormBlock(form, saved)).toEqual({ ...saved, updatedAt: expect.any(String) })
  })

  it('shows Sunday, which launchd also writes as 0, as its Sunday', () => {
    expect(scheduleFormOfBlock(spec({ schedule: { kind: 'calendar', entries: [{ hour: 7, minute: 0, weekday: 0 }] } })).calendarWeekdays).toEqual([7])
    expect(scheduleFormOfBlock(spec({ schedule: { kind: 'window', start: { hour: 9, minute: 0 }, stop: { hour: 17, minute: 0 }, weekdays: [0, 6] } })).windowWeekdays).toEqual([7, 6])
  })

  it('says what is missing', () => {
    const form = { ...newScheduleFormBlock(), key: 'water-garden', title: 'Water', ccPrompt: 'Look', ccCwd: '/garden' }
    expect(scheduleFormProblemBlock(form)).toBeNull()
    expect(scheduleFormProblemBlock({ ...form, key: 'Water Garden' })).toMatch(/lowercase/)
    expect(scheduleFormProblemBlock({ ...form, calendarEntries: [{ hour: NaN, minute: 0 }] })).toMatch(/Hour/)
    expect(scheduleFormProblemBlock({ ...form, triggerKind: 'window', windowStopHour: 8 })).toMatch(/after start/)
    expect(scheduleFormProblemBlock({ ...form, ccSessionMode: 'resume' })).toMatch(/Session id/)
  })
})
