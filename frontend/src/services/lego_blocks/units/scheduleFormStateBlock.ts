// The schedule form's fields, and the way from a saved schedule to them and back. Pure; ScheduleFormBlock draws them.

import type {
  ScheduleExecutionSpecBlock,
  ScheduleSessionModeBlock,
  ScheduleSpecBlock,
  ScheduleTriggerSpecBlock,
} from '@/services/lego_blocks/integrations/schedulesBlock'

const KEY_PATTERN = /^[a-z0-9][a-z0-9-]{0,62}$/
export const SCHEDULE_LABEL_PREFIX_BLOCK = 'com.thinkingspace.'

type ExecutionKind = ScheduleExecutionSpecBlock['kind']
type TriggerKind = ScheduleTriggerSpecBlock['kind']

/** What the schedule form holds: every field of every kind, so that nothing typed is lost by looking at another kind. */
export interface ScheduleFormStateBlock {
  key: string
  title: string
  description: string
  enabled: boolean
  triggerKind: TriggerKind
  /** `weekdays`: a time with days of its own, in a schedule whose times do not share them. Choosing days for all takes their place. */
  calendarEntries: Array<{ hour: number; minute: number; weekdays?: number[] }>
  // Weekdays apply uniformly to every calendar entry. Empty = every day.
  calendarWeekdays: number[]
  intervalSeconds: number
  windowStartHour: number
  windowStartMinute: number
  windowStopHour: number
  windowStopMinute: number
  windowWeekdays: number[]
  executionKind: ExecutionKind
  shellCommand: string
  shellArgsText: string
  shellCwd: string
  ccPrompt: string
  ccCwd: string
  ccSessionMode: ScheduleSessionModeBlock
  ccSessionId: string
  ccModel: string
  ccSkipPermissions: boolean
  ccBinary: string
}

export function newScheduleFormBlock(): ScheduleFormStateBlock {
  return {
    key: '',
    title: '',
    description: '',
    enabled: true,
    triggerKind: 'calendar',
    calendarEntries: [{ hour: 9, minute: 0 }],
    calendarWeekdays: [],
    intervalSeconds: 3600,
    windowStartHour: 9,
    windowStartMinute: 0,
    windowStopHour: 17,
    windowStopMinute: 0,
    windowWeekdays: [1, 2, 3, 4, 5],
    executionKind: 'claude-code',
    shellCommand: '',
    shellArgsText: '',
    shellCwd: '',
    ccPrompt: '',
    ccCwd: '',
    ccSessionMode: 'new',
    ccSessionId: '',
    ccModel: '',
    ccSkipPermissions: false,
    ccBinary: '',
  }
}

/** The form as a saved schedule fills it. */
export function scheduleFormOfBlock(spec: ScheduleSpecBlock): ScheduleFormStateBlock {
  const base = newScheduleFormBlock()
  base.key = spec.key
  base.title = spec.title
  base.description = spec.description ?? ''
  base.enabled = spec.enabled
  if (spec.schedule.kind === 'calendar') {
    base.triggerKind = 'calendar'
    // Per-entry weekdays become one set for all where the entries agree, and stay with their time where not.
    const uniqueTimes = new Map<string, { hour: number; minute: number; weekdays: Set<number> }>()
    for (const e of spec.schedule.entries) {
      const key = `${e.hour}:${e.minute}`
      const slot = uniqueTimes.get(key) ?? { hour: e.hour, minute: e.minute, weekdays: new Set<number>() }
      if (typeof e.weekday === 'number') slot.weekdays.add(e.weekday || 7) // launchd takes 0 for Sunday too
      uniqueTimes.set(key, slot)
    }
    const weekdaySets = Array.from(uniqueTimes.values()).map((s) => Array.from(s.weekdays).sort().join(','))
    const allMatch = weekdaySets.every((s) => s === weekdaySets[0])
    base.calendarWeekdays = allMatch && weekdaySets[0] ? weekdaySets[0].split(',').map(Number) : []
    base.calendarEntries = Array.from(uniqueTimes.values()).map((s) => ({
      hour: s.hour, minute: s.minute, ...(!allMatch && s.weekdays.size > 0 ? { weekdays: Array.from(s.weekdays) } : {}),
    }))
  } else if (spec.schedule.kind === 'interval') {
    base.triggerKind = 'interval'
    base.intervalSeconds = spec.schedule.seconds
  } else {
    base.triggerKind = 'window'
    base.windowStartHour = spec.schedule.start.hour
    base.windowStartMinute = spec.schedule.start.minute
    base.windowStopHour = spec.schedule.stop.hour
    base.windowStopMinute = spec.schedule.stop.minute
    base.windowWeekdays = [...new Set((spec.schedule.weekdays ?? []).map(day => day || 7))]
  }
  if (spec.execution.kind === 'shell') {
    base.executionKind = 'shell'
    base.shellCommand = spec.execution.command
    base.shellArgsText = spec.execution.args.join('\n')
    base.shellCwd = spec.execution.cwd ?? ''
  } else {
    base.executionKind = 'claude-code'
    base.ccPrompt = spec.execution.prompt
    base.ccCwd = spec.execution.cwd
    base.ccSessionMode = spec.execution.session?.mode ?? 'new'
    base.ccSessionId = spec.execution.session?.id ?? ''
    base.ccModel = spec.execution.model ?? ''
    base.ccSkipPermissions = spec.execution.skipPermissions ?? false
    base.ccBinary = spec.execution.claudeBinary ?? ''
  }
  return base
}

/** What keeps the form from being saved, in words; null when nothing does. */
export function scheduleFormProblemBlock(s: ScheduleFormStateBlock): string | null {
  if (!s.key.trim()) return 'Key is required'
  if (!KEY_PATTERN.test(s.key)) return 'Key must be lowercase letters, digits, hyphens (max 63 chars, no leading hyphen)'
  if (!s.title.trim()) return 'Title is required'
  if (s.triggerKind === 'calendar') {
    if (s.calendarEntries.length === 0) return 'At least one calendar entry is required'
    for (const e of s.calendarEntries) {
      if (!Number.isFinite(e.hour) || e.hour < 0 || e.hour > 23) return 'Hour must be 0–23'
      if (!Number.isFinite(e.minute) || e.minute < 0 || e.minute > 59) return 'Minute must be 0–59'
    }
  } else if (s.triggerKind === 'interval') {
    if (!Number.isFinite(s.intervalSeconds) || s.intervalSeconds <= 0) return 'Interval seconds must be positive'
  } else {
    if (!Number.isFinite(s.windowStartHour) || s.windowStartHour < 0 || s.windowStartHour > 23) return 'Start hour must be 0–23'
    if (!Number.isFinite(s.windowStartMinute) || s.windowStartMinute < 0 || s.windowStartMinute > 59) return 'Start minute must be 0–59'
    if (!Number.isFinite(s.windowStopHour) || s.windowStopHour < 0 || s.windowStopHour > 23) return 'Stop hour must be 0–23'
    if (!Number.isFinite(s.windowStopMinute) || s.windowStopMinute < 0 || s.windowStopMinute > 59) return 'Stop minute must be 0–59'
    const startMin = s.windowStartHour * 60 + s.windowStartMinute
    const stopMin = s.windowStopHour * 60 + s.windowStopMinute
    if (stopMin <= startMin) return 'Stop time must be after start time (overnight windows not supported)'
  }
  if (s.executionKind === 'shell') {
    if (!s.shellCommand.trim()) return 'Shell command is required'
  } else {
    if (!s.ccPrompt.trim()) return 'Prompt is required'
    if (!s.ccCwd.trim()) return 'Working directory is required for claude-code'
    if (s.ccSessionMode === 'resume' && !s.ccSessionId.trim()) return 'Session id is required for resume mode'
  }
  return null
}

const linesOf = (text: string) => text.split('\n').map((line) => line.trim()).filter(Boolean)

/** The schedule the form describes. `original` is the one it was opened with: what the form does not show
 *  (settings, Telegram, a label of its own, an argument of several lines) stays as it was. */
export function scheduleOfFormBlock(s: ScheduleFormStateBlock, original?: ScheduleSpecBlock): ScheduleSpecBlock {
  const now = new Date().toISOString()
  let schedule: ScheduleTriggerSpecBlock
  if (s.triggerKind === 'calendar') {
    const entries = s.calendarEntries.flatMap((e) => {
      const days = s.calendarWeekdays.length > 0 ? s.calendarWeekdays : e.weekdays ?? []
      return days.length === 0
        ? [{ hour: e.hour, minute: e.minute }]
        : days.map((wd) => ({ hour: e.hour, minute: e.minute, weekday: wd }))
    })
    schedule = { kind: 'calendar', entries }
  } else if (s.triggerKind === 'interval') {
    schedule = { kind: 'interval', seconds: s.intervalSeconds }
  } else {
    schedule = {
      kind: 'window',
      start: { hour: s.windowStartHour, minute: s.windowStartMinute },
      stop: { hour: s.windowStopHour, minute: s.windowStopMinute },
      ...(s.windowWeekdays.length > 0 ? { weekdays: s.windowWeekdays } : {}),
    }
  }

  const before = original?.execution
  const execution: ScheduleExecutionSpecBlock = s.executionKind === 'shell'
    ? {
      ...(before?.kind === 'shell' ? before : {}),
      kind: 'shell',
      command: s.shellCommand.trim(),
      args: before?.kind === 'shell' && before.args.join('\n') === s.shellArgsText ? before.args : linesOf(s.shellArgsText),
      cwd: s.shellCwd.trim() || null,
    }
    : {
      ...(before?.kind === 'claude-code' ? before : {}),
      kind: 'claude-code',
      prompt: s.ccPrompt,
      cwd: s.ccCwd.trim(),
      session: { mode: s.ccSessionMode, id: s.ccSessionMode === 'resume' ? s.ccSessionId.trim() : null },
      model: s.ccModel.trim() || null,
      skipPermissions: s.ccSkipPermissions,
      claudeBinary: s.ccBinary.trim() || null,
    }

  return {
    key: s.key.trim(),
    label: original?.label ?? `${SCHEDULE_LABEL_PREFIX_BLOCK}${s.key.trim()}`,
    title: s.title.trim(),
    description: s.description.trim() || undefined,
    enabled: s.enabled,
    schedule,
    execution,
    managedBy: original?.managedBy ?? 'thinking-space',
    createdAt: original?.createdAt ?? now,
    updatedAt: now,
  }
}
