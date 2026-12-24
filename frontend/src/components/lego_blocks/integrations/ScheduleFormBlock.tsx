import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { Switch } from '@/components/lego_blocks/units/ui/switch'
import { cn } from '@/lib/utils'
import InlineEditorBlock, { preloadInlineEditorBlock, type InlineEditorBlockHandle } from '@/components/lego_blocks/units/ui/InlineEditorBlock'
import { getScheduleBlock, saveScheduleBlock } from '@/services/lego_blocks/integrations/schedulesBlock'
import type { ScheduleSessionModeBlock, ScheduleSpecBlock } from '@/services/lego_blocks/integrations/schedulesBlock'
import {
  SCHEDULE_LABEL_PREFIX_BLOCK,
  newScheduleFormBlock,
  scheduleFormOfBlock,
  scheduleFormProblemBlock,
  scheduleOfFormBlock,
  type ScheduleFormStateBlock,
} from '@/services/lego_blocks/units/scheduleFormStateBlock'
import { InputBlock, NativeSelectBlock, FIELD_FRAME_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/ControlsBlock'
import { HeadingBlock } from '@/components/lego_blocks/units/ui/HeadingBlock'
import { ChipBlock } from '@/components/lego_blocks/units/ui/ChipBlock'
import { BannerBlock, LoadingStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { panelClassBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'

interface ScheduleFormBlockProps {
  mode: 'create' | 'edit'
  editKey?: string
  /** On or off as last saved, also by the switch above the form. */
  enabled?: boolean
  /** Fires after a successful save so parents can refresh state / re-fetch. */
  onSaved?: (spec: ScheduleSpecBlock) => void
  /** Notified when the spec for editKey is loaded (lets parents render run controls). */
  onLoaded?: (spec: ScheduleSpecBlock) => void
}

// launchd weekday numbers: 1=Mon, 2=Tue, ..., 6=Sat, 7=Sun. Empty array = every day.
const WEEKDAY_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 1, label: 'Mon' },
  { value: 2, label: 'Tue' },
  { value: 3, label: 'Wed' },
  { value: 4, label: 'Thu' },
  { value: 5, label: 'Fri' },
  { value: 6, label: 'Sat' },
  { value: 7, label: 'Sun' },
]

const dayName = (day: number) => WEEKDAY_OPTIONS.find(({ value }) => value === (day || 7))?.label ?? ''

const FIELD_LABEL = 'text-label leading-4 font-medium text-muted-foreground mb-1'
const INPUT_BASE = 'w-full px-2.5'

/** A several-line box in INPUT_BASE's frame. Enter is a new line. */
function ScheduleTextAreaBlock({ value, onChange, placeholder, ariaLabel, rows, markdown, className }: {
  value: string
  onChange: (next: string) => void
  placeholder?: string
  ariaLabel: string
  rows: number
  markdown?: boolean
  className?: string
}) {
  const editorRef = useRef<InlineEditorBlockHandle | null>(null)
  return (
    <div
      onMouseDown={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); editorRef.current?.focus() } }}
      className={cn(FIELD_FRAME_CLASS_BLOCK, 'cursor-text px-2.5 py-1.5 text-body', className)}
    >
      <InlineEditorBlock
        ref={editorRef}
        value={value}
        onChange={onChange}
        multiline
        submitOn="mod-enter"
        placeholder={placeholder}
        ariaLabel={ariaLabel}
        markdown={markdown}
        style={{ minHeight: `${rows * 1.625}em` }}
      />
    </div>
  )
}

/** A one-line box in INPUT_BASE's frame. */
function ScheduleTextFieldBlock({ value, onChange, placeholder, ariaLabel, disabled }: {
  value: string
  onChange: (next: string) => void
  placeholder?: string
  ariaLabel: string
  disabled?: boolean
}) {
  const editorRef = useRef<InlineEditorBlockHandle | null>(null)
  return (
    <div
      onMouseDown={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); editorRef.current?.focus() } }}
      className={cn(FIELD_FRAME_CLASS_BLOCK, 'flex min-h-8 cursor-text items-center px-2.5 py-1 text-body')}
    >
      <InlineEditorBlock
        ref={editorRef}
        className="min-w-0 flex-1 overflow-hidden"
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        ariaLabel={ariaLabel}
        disabled={disabled}
        markdown={false}
      />
    </div>
  )
}

function WeekdayPicker({ selected, onChange }: { selected: number[]; onChange: (next: number[]) => void }) {
  const set = new Set(selected)
  return (
    <div className="flex flex-wrap gap-1.5">
      {WEEKDAY_OPTIONS.map(({ value, label }) => {
        const active = set.has(value)
        return (
          <ChipBlock
            key={value}
            on={active}
            onClick={() => {
              const next = new Set(set)
              if (active) next.delete(value); else next.add(value)
              onChange(Array.from(next).sort((a, b) => a - b))
            }}
          >
            {label}
          </ChipBlock>
        )
      })}
    </div>
  )
}

interface FieldsProps {
  state: ScheduleFormStateBlock
  setState: Dispatch<SetStateAction<ScheduleFormStateBlock>>
}

function BasicsFields({ state, setState, keyLocked }: FieldsProps & { keyLocked: boolean }) {
  return (
    <section className={cn(panelClassBlock(), 'space-y-3 p-4')}>
      <HeadingBlock level="group">Basics</HeadingBlock>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <div className={FIELD_LABEL}>Key (slug)</div>
          <ScheduleTextFieldBlock
            value={state.key}
            onChange={(next) => setState((s) => ({ ...s, key: next }))}
            disabled={keyLocked}
            placeholder="my-schedule"
            ariaLabel="Key (slug)"
          />
        </div>
        <div>
          <div className={FIELD_LABEL}>Title</div>
          <ScheduleTextFieldBlock
            value={state.title}
            onChange={(next) => setState((s) => ({ ...s, title: next }))}
            placeholder="Nightly autocommit"
            ariaLabel="Title"
          />
        </div>
      </div>
      <div>
        <div className={FIELD_LABEL}>Description (optional)</div>
        <ScheduleTextAreaBlock
          value={state.description}
          onChange={(next) => setState((s) => ({ ...s, description: next }))}
          ariaLabel="Description"
          rows={2}
        />
      </div>
      <label className="flex items-center gap-2 text-reading leading-5">
        <Switch
          checked={state.enabled}
          onCheckedChange={(checked) => setState((s) => ({ ...s, enabled: checked }))}
        />
        Enabled (bootstrap into launchd on save)
      </label>
    </section>
  )
}

function CalendarFields({ state, setState }: FieldsProps) {
  return (
    <div className="space-y-2">
      {state.calendarEntries.map((entry, idx) => (
        <div key={idx} className="flex items-center gap-2">
          <InputBlock
            className={cn(INPUT_BASE, 'w-20')}
            type="number"
            min={0}
            max={23}
            value={entry.hour}
            onChange={(e) => {
              const hour = Number.parseInt(e.target.value, 10)
              setState((s) => ({
                ...s,
                calendarEntries: s.calendarEntries.map((x, i) => i === idx ? { ...x, hour } : x),
              }))
            }}
          />
          <span className="text-muted-foreground">:</span>
          <InputBlock
            className={cn(INPUT_BASE, 'w-20')}
            type="number"
            min={0}
            max={59}
            value={entry.minute}
            onChange={(e) => {
              const minute = Number.parseInt(e.target.value, 10)
              setState((s) => ({
                ...s,
                calendarEntries: s.calendarEntries.map((x, i) => i === idx ? { ...x, minute } : x),
              }))
            }}
          />
          {state.calendarWeekdays.length === 0 && entry.weekdays && (
            <span className="text-label text-muted-foreground">{entry.weekdays.map(dayName).join(', ')}</span>
          )}
          {state.calendarEntries.length > 1 && (
            <Button
              square
              onClick={() => setState((s) => ({
                ...s,
                calendarEntries: s.calendarEntries.filter((_, i) => i !== idx),
              }))}
              title="Remove"
            >
              <APP_ICONS.delete className="text-muted-foreground" />
            </Button>
          )}
        </div>
      ))}
      <Button
        variant="outline"
        onClick={() => setState((s) => ({
          ...s,
          calendarEntries: [...s.calendarEntries, { hour: 0, minute: 0 }],
        }))}
      >
        <Plus />
        Add time
      </Button>
      <div className="pt-2">
        <div className={FIELD_LABEL}>Days (leave all unchecked for every day)</div>
        <WeekdayPicker
          selected={state.calendarWeekdays}
          onChange={(weekdays) => setState((s) => ({ ...s, calendarWeekdays: weekdays }))}
        />
      </div>
    </div>
  )
}

/** A time as hour and minute. */
function TimeFields({ hour, minute, onHour, onMinute }: { hour: number; minute: number; onHour: (hour: number) => void; onMinute: (minute: number) => void }) {
  return (
    <div className="flex items-center gap-2">
      <InputBlock
        className={cn(INPUT_BASE, 'w-20')}
        type="number" min={0} max={23}
        value={hour}
        onChange={(e) => onHour(Number.parseInt(e.target.value, 10))}
      />
      <span className="text-muted-foreground">:</span>
      <InputBlock
        className={cn(INPUT_BASE, 'w-20')}
        type="number" min={0} max={59}
        value={minute}
        onChange={(e) => onMinute(Number.parseInt(e.target.value, 10))}
      />
    </div>
  )
}

function WindowFields({ state, setState }: FieldsProps) {
  return (
    <div className="space-y-3">
      <p className="text-label leading-4 text-muted-foreground">
        Window jobs spawn the command at start time and SIGTERM it at stop time.
        Suitable for long-running processes that should only run during a daily window.
      </p>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <div className={FIELD_LABEL}>Start (HH:MM)</div>
          <TimeFields
            hour={state.windowStartHour}
            minute={state.windowStartMinute}
            onHour={(hour) => setState((s) => ({ ...s, windowStartHour: hour }))}
            onMinute={(minute) => setState((s) => ({ ...s, windowStartMinute: minute }))}
          />
        </div>
        <div>
          <div className={FIELD_LABEL}>Stop (HH:MM)</div>
          <TimeFields
            hour={state.windowStopHour}
            minute={state.windowStopMinute}
            onHour={(hour) => setState((s) => ({ ...s, windowStopHour: hour }))}
            onMinute={(minute) => setState((s) => ({ ...s, windowStopMinute: minute }))}
          />
        </div>
      </div>
      <div>
        <div className={FIELD_LABEL}>Days (leave all unchecked for every day)</div>
        <WeekdayPicker
          selected={state.windowWeekdays}
          onChange={(weekdays) => setState((s) => ({ ...s, windowWeekdays: weekdays }))}
        />
      </div>
    </div>
  )
}

function TriggerFields({ state, setState }: FieldsProps) {
  return (
    <section className={cn(panelClassBlock(), 'space-y-3 p-4')}>
      <HeadingBlock level="group">Schedule</HeadingBlock>
      <div className="flex flex-wrap gap-4 text-reading leading-5">
        <label className="flex items-center gap-1.5">
          <InputBlock
            type="radio"
            checked={state.triggerKind === 'calendar'}
            onChange={() => setState((s) => ({ ...s, triggerKind: 'calendar' }))}
          />
          Calendar (specific times)
        </label>
        <label className="flex items-center gap-1.5">
          <InputBlock
            type="radio"
            checked={state.triggerKind === 'interval'}
            onChange={() => setState((s) => ({ ...s, triggerKind: 'interval' }))}
          />
          Interval (every N seconds)
        </label>
        <label className="flex items-center gap-1.5">
          <InputBlock
            type="radio"
            checked={state.triggerKind === 'window'}
            onChange={() => setState((s) => ({ ...s, triggerKind: 'window' }))}
          />
          Window (run from start to stop)
        </label>
      </div>

      {state.triggerKind === 'calendar' ? (
        <CalendarFields state={state} setState={setState} />
      ) : state.triggerKind === 'interval' ? (
        <div>
          <div className={FIELD_LABEL}>Seconds between fires</div>
          <InputBlock
            className={cn(INPUT_BASE, 'w-40')}
            type="number"
            min={1}
            value={state.intervalSeconds}
            onChange={(e) => setState((s) => ({ ...s, intervalSeconds: Number.parseInt(e.target.value, 10) }))}
          />
        </div>
      ) : (
        <WindowFields state={state} setState={setState} />
      )}
    </section>
  )
}

function ShellFields({ state, setState }: FieldsProps) {
  return (
    <div className="space-y-3">
      <div>
        <div className={FIELD_LABEL}>Command (absolute path)</div>
        <ScheduleTextFieldBlock
          value={state.shellCommand}
          onChange={(next) => setState((s) => ({ ...s, shellCommand: next }))}
          placeholder="/Users/you/.cc-anchor/autocommit.sh"
          ariaLabel="Shell command"
        />
      </div>
      <div>
        <div className={FIELD_LABEL}>Arguments (one per line)</div>
        <ScheduleTextAreaBlock
          className="font-mono text-label leading-4"
          value={state.shellArgsText}
          onChange={(next) => setState((s) => ({ ...s, shellArgsText: next }))}
          ariaLabel="Arguments (one per line)"
          markdown={false}
          rows={3}
        />
      </div>
      <div>
        <div className={FIELD_LABEL}>Working directory (optional)</div>
        <ScheduleTextFieldBlock
          value={state.shellCwd}
          onChange={(next) => setState((s) => ({ ...s, shellCwd: next }))}
          placeholder="/Volumes/.../Thinking-Space"
          ariaLabel="Working directory"
        />
      </div>
    </div>
  )
}

function ClaudeCodeFields({ state, setState }: FieldsProps) {
  return (
    <div className="space-y-3">
      <div>
        <div className={FIELD_LABEL}>Prompt</div>
        <ScheduleTextAreaBlock
          value={state.ccPrompt}
          onChange={(next) => setState((s) => ({ ...s, ccPrompt: next }))}
          placeholder="What should Claude do?"
          ariaLabel="Prompt"
          rows={5}
        />
      </div>
      <div>
        <div className={FIELD_LABEL}>Working directory</div>
        <ScheduleTextFieldBlock
          value={state.ccCwd}
          onChange={(next) => setState((s) => ({ ...s, ccCwd: next }))}
          placeholder="/Volumes/.../Thinking-Space"
          ariaLabel="Claude Code working directory"
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <div className={FIELD_LABEL}>Session mode</div>
          <NativeSelectBlock
            className={INPUT_BASE}
            value={state.ccSessionMode}
            onChange={(e) => setState((s) => ({ ...s, ccSessionMode: e.target.value as ScheduleSessionModeBlock }))}
          >
            <option value="new">New (fresh context)</option>
            <option value="continue">Continue (last session in cwd)</option>
            <option value="resume">Resume (specific id)</option>
          </NativeSelectBlock>
        </div>
        {state.ccSessionMode === 'resume' && (
          <div>
            <div className={FIELD_LABEL}>Session id</div>
            <ScheduleTextFieldBlock
              value={state.ccSessionId}
              onChange={(next) => setState((s) => ({ ...s, ccSessionId: next }))}
              placeholder="01H…"
              ariaLabel="Session id"
            />
          </div>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <div className={FIELD_LABEL}>Model (optional)</div>
          <ScheduleTextFieldBlock
            value={state.ccModel}
            onChange={(next) => setState((s) => ({ ...s, ccModel: next }))}
            placeholder="opus / sonnet / haiku"
            ariaLabel="Model"
          />
        </div>
        <div>
          <div className={FIELD_LABEL}>Claude binary (optional)</div>
          <ScheduleTextFieldBlock
            value={state.ccBinary}
            onChange={(next) => setState((s) => ({ ...s, ccBinary: next }))}
            placeholder="/opt/homebrew/bin/claude"
            ariaLabel="Claude binary"
          />
        </div>
      </div>
      <label className="flex items-center gap-2 text-reading leading-5">
        <Switch
          checked={state.ccSkipPermissions}
          onCheckedChange={(checked) => setState((s) => ({ ...s, ccSkipPermissions: checked }))}
        />
        Skip permission prompts (<code className="font-mono">--dangerously-skip-permissions</code>)
      </label>
    </div>
  )
}

function ExecutionFields({ state, setState }: FieldsProps) {
  return (
    <section className={cn(panelClassBlock(), 'space-y-3 p-4')}>
      <HeadingBlock level="group">Execution</HeadingBlock>
      <div className="flex gap-4 text-reading leading-5">
        <label className="flex items-center gap-1.5">
          <InputBlock
            type="radio"
            checked={state.executionKind === 'shell'}
            onChange={() => setState((s) => ({ ...s, executionKind: 'shell' }))}
          />
          Shell command
        </label>
        <label className="flex items-center gap-1.5">
          <InputBlock
            type="radio"
            checked={state.executionKind === 'claude-code'}
            onChange={() => setState((s) => ({ ...s, executionKind: 'claude-code' }))}
          />
          Claude Code
        </label>
      </div>

      {state.executionKind === 'shell' ? (
        <ShellFields state={state} setState={setState} />
      ) : (
        <ClaudeCodeFields state={state} setState={setState} />
      )}
    </section>
  )
}

export default function ScheduleFormBlock({ mode, editKey, enabled, onSaved, onLoaded }: ScheduleFormBlockProps) {
  const navigate = useNavigate()
  const [state, setState] = useState<ScheduleFormStateBlock>(newScheduleFormBlock)
  useEffect(() => { preloadInlineEditorBlock() }, [])
  const [loading, setLoading] = useState(mode === 'edit')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [original, setOriginal] = useState<ScheduleSpecBlock | undefined>()

  useEffect(() => {
    if (mode !== 'edit' || !editKey) return
    let cancelled = false
    setLoading(true)
    getScheduleBlock(editKey)
      .then((spec) => {
        if (cancelled) return
        if (!spec) {
          setError(`Schedule "${editKey}" not found`)
        } else {
          setState(scheduleFormOfBlock(spec))
          setOriginal(spec)
          onLoaded?.(spec)
        }
      })
      .catch((err) => !cancelled && setError(err instanceof Error ? err.message : 'Failed to load'))
      .finally(() => !cancelled && setLoading(false))
    return () => { cancelled = true }
  }, [mode, editKey])

  const previewLabel = original?.label ?? `${SCHEDULE_LABEL_PREFIX_BLOCK}${state.key.trim() || '…'}`

  useEffect(() => {
    if (enabled !== undefined) setState((s) => ({ ...s, enabled }))
  }, [enabled])

  const handleSave = useCallback(async () => {
    const problem = scheduleFormProblemBlock(state)
    if (problem) {
      setError(problem)
      return
    }
    setError(null)
    setBusy(true)
    try {
      const spec = scheduleOfFormBlock(state, original)
      // Saving takes the place of what has the key
      if (mode === 'create' && await getScheduleBlock(spec.key)) {
        setError(`There is already a schedule with the key “${spec.key}”. Choose another key.`)
        return
      }
      const saved = await saveScheduleBlock(spec)
      if (mode === 'edit') setOriginal(saved)
      onSaved?.(saved)
      if (mode === 'create') {
        navigate(`/ai/schedules/${saved.key}`)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setBusy(false)
    }
  }, [state, original, mode, navigate, onSaved])

  if (loading) {
    return (
      <LoadingStateBlock rows={6} label="Opening the schedule" />
    )
  }

  return (
    <div className="space-y-6">
      <p className="text-label leading-4 text-muted-foreground">
        Label: <code className="font-mono">{previewLabel}</code>
      </p>

      {error && (
        <BannerBlock tone="bad">{error}</BannerBlock>
      )}

      <BasicsFields state={state} setState={setState} keyLocked={mode === 'edit'} />

      <TriggerFields state={state} setState={setState} />

      <ExecutionFields state={state} setState={setState} />

      {/* ── Actions ── */}
      <div className="flex items-center justify-end">
        <Button onClick={handleSave} busy={busy}>
          {mode === 'create' ? 'Create schedule' : 'Save changes'}
        </Button>
      </div>
    </div>
  )
}
