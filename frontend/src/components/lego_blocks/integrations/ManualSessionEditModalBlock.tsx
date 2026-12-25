import { humanDurationBlock } from '@/services/lego_blocks/units/localDateBlock'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { PopoverBlock } from '@/components/lego_blocks/units/ui/PopoverBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { DialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'
import InlineEditorBlock, { preloadInlineEditorBlock, type InlineEditorBlockHandle } from '@/components/lego_blocks/units/ui/InlineEditorBlock'
import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import {
  appendManualSession,
  editManualSession,
  deleteManualSession,
} from '@/services/lego_blocks/integrations/manualSessionBlock'
import type { ManualSessionRecord } from '@/services/lego_blocks/units/manualSessionParserBlock'
import { wakingDayBlock } from '@/services/lego_blocks/units/wakingDayBlock'
import { InputBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'

interface Props {
  /** Existing record to edit; omit/null to create a new one. */
  record?: ManualSessionRecord | null
  /** Existing project labels for the combobox (noise buckets already excluded). */
  knownProjects: string[]
  /** Day the drill is on (YYYY-MM-DD, local) — the new session defaults to it. */
  defaultDateIso?: string | null
  onClose: () => void
  /** Called after a successful create/edit/delete so the caller refreshes. */
  onSaved: () => void
}

function pad(n: number): string { return String(n).padStart(2, '0') }
function todayLocalIso(): string {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
function nowLocalTime(): string {
  const d = new Date()
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}
function msToLocalDate(ms: number): string {
  const d = new Date(ms)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
function msToLocalTime(ms: number): string {
  const d = new Date(ms)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}
const wholeNumber = (typed: string): number => Math.max(0, parseInt(typed, 10) || 0)
/** The date on which a time of day `dayIso` comes. A day runs from waking up to waking up: what is logged for it at
 *  half past midnight was after midnight, and on the day's own date it would count for the day before. */
function dateInDay(dayIso: string, time: string): string {
  const next = new Date(`${dayIso}T${time}`)
  next.setDate(next.getDate() + 1)
  const isNight = Number(time.slice(0, 2)) < 6
  return isNight && next.getTime() <= Date.now() && wakingDayBlock(next) === dayIso ? msToLocalDate(next.getTime()) : dayIso
}
/** Project combobox: filter existing projects, or deliberately create a new
 *  label only when nothing matches — keeps "Painting/painting" from splitting. */
function ProjectCombobox({
  value,
  onChange,
  projects,
}: {
  value: string
  onChange: (v: string) => void
  projects: string[]
}) {
  const [open, setOpen] = useState(false)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const trimmed = value.trim()
  const matches = useMemo(() => {
    const q = trimmed.toLowerCase()
    return projects.filter(p => p.toLowerCase().includes(q)).slice(0, 8)
  }, [projects, trimmed])
  const exactExists = projects.some(p => p.toLowerCase() === trimmed.toLowerCase())

  return (
    <div className="relative">
      <InputBlock
        ref={inputRef}
        type="text"
        value={value}
        placeholder="e.g. Painting"
        onChange={e => { onChange(e.target.value); setOpen(true) }}
        onFocus={() => setOpen(true)}
        onBlur={() => window.setTimeout(() => setOpen(false), 120)}
        className="w-full px-2 py-1.5 text-label leading-4"
      />
      {open && (matches.length > 0 || (trimmed && !exactExists)) && (
        <PopoverBlock anchor={inputRef} onClose={() => setOpen(false)} role="listbox" label="Projects" focusIn="never" width={inputRef.current?.offsetWidth} maxHeight={208} className="rounded-md py-1">
          {matches.map(p => (
            <button
              key={p}
              type="button" role="option" aria-selected={p === value}
              onClick={() => { onChange(p); setOpen(false) }}
              onMouseDown={e => { e.preventDefault(); onChange(p); setOpen(false) }}
              className="flex w-full items-center px-2.5 py-1 text-left text-label leading-4 text-foreground/85 hover:bg-foreground/[0.06]"
            >
              {p}
            </button>
          ))}
          {trimmed && !exactExists && (
            <button
              type="button" role="option" aria-selected={false}
              onClick={() => { onChange(trimmed); setOpen(false) }}
              onMouseDown={e => { e.preventDefault(); onChange(trimmed); setOpen(false) }}
              className="flex w-full items-center gap-1.5 border-t border-border/30 px-2.5 py-1 text-left text-label leading-4 text-foreground/85 hover:bg-foreground/[0.06]"
            >
              <Plus className="h-3 w-3 text-muted-foreground" />
              Create “{trimmed}”
            </button>
          )}
        </PopoverBlock>
      )}
    </div>
  )
}

export default function ManualSessionEditModalBlock({
  record,
  knownProjects,
  defaultDateIso,
  onClose,
  onSaved,
}: Props) {
  const isEdit = !!record
  const [project, setProject] = useState(record?.project ?? '')
  const [topic, setTopic] = useState(record?.topic ?? '')
  const [note, setNote] = useState(record?.note ?? '')
  const noteRef = useRef<InlineEditorBlockHandle | null>(null)
  useEffect(() => { preloadInlineEditorBlock() }, [])
  const [pickedDate, setDate] = useState(record ? msToLocalDate(record.startMs) : null)
  const [startTime, setStartTime] = useState(record ? msToLocalTime(record.startMs) : nowLocalTime())
  const date = pickedDate ?? (defaultDateIso ? dateInDay(defaultDateIso, startTime) : todayLocalIso())
  const initialDurMin = record ? Math.max(1, Math.round((record.endMs - record.startMs) / 60_000)) : 60
  const [hours, setHours] = useState(String(Math.floor(initialDurMin / 60)))
  const [minutes, setMinutes] = useState(String(initialDurMin % 60))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const startMs = useMemo(() => {
    const ms = Date.parse(`${date}T${startTime}`)
    return Number.isFinite(ms) ? ms : null
  }, [date, startTime])
  const durationMs = (wholeNumber(hours) * 60 + wholeNumber(minutes)) * 60_000

  /** Saving was tried: from then on the form says what is missing. */
  const [tried, setTried] = useState(false)
  const isValid = !!project.trim() && startMs != null && durationMs >= 60_000

  const handleSave = async () => {
    if (!isValid || startMs == null) { setTried(true); return }
    setSaving(true)
    setError(null)
    const proj = project.trim()
    const top = topic.trim() || proj
    const ok = isEdit
      ? await editManualSession(getVaultFS(), {
          key: record!.key,
          project: proj,
          topic: top,
          note: note.trim() || undefined,
          startMs,
          endMs: startMs + durationMs,
        })
      : await appendManualSession(getVaultFS(), {
          key: (crypto.randomUUID?.() ?? `manual-${Date.now()}-${Math.random().toString(36).slice(2)}`),
          project: proj,
          topic: top,
          note: note.trim() || undefined,
          startMs,
          endMs: startMs + durationMs,
          recordedAt: Date.now(),
        })
    setSaving(false)
    if (!ok) {
      setError('Could not save — enable vault-backed AI Activity in Settings first.')
      return
    }
    onSaved()
    onClose()
  }

  const handleDelete = async () => {
    if (!record) return
    setSaving(true)
    const ok = await deleteManualSession(getVaultFS(), record.key)
    setSaving(false)
    if (!ok) { setError('Could not delete this session.'); return }
    onSaved()
    onClose()
  }

  return (
    <DialogBlock
      title={isEdit ? 'Edit logged session' : 'Log a session'}
      description={isEdit ? undefined : 'Add time you spent without an AI, such as painting or reading on paper.'}
      width={448}
      busy={saving}
      onClose={onClose}
      footer={(
        <>
          {isEdit && (
            <Button type="button" variant="outline" destructive className="mr-auto" onClick={handleDelete} disabled={saving}>
              <APP_ICONS.delete />
              Delete
            </Button>
          )}
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="button" onClick={handleSave} busy={saving}>
            {isEdit ? 'Save' : 'Log session'}
          </Button>
        </>
      )}
    >
    <div className="space-y-3 text-label leading-4">
      <label className="flex flex-col gap-1">
        <span className="text-caption text-muted-foreground">Project or activity</span>
        <ProjectCombobox value={project} onChange={setProject} projects={knownProjects} />
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-caption text-muted-foreground">What did you do?</span>
        <InlineEditorBlock
          value={topic}
          placeholder="e.g. Studio session — landscape"
          onChange={setTopic}
          markdown={false}
          ariaLabel="What did you do?"
          className="overflow-hidden rounded-md border border-border/50 bg-background/60 px-2 py-1.5 text-label leading-4 text-foreground focus-within:border-border"
        />
      </label>

      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-caption text-muted-foreground">Date</span>
          <InputBlock
            type="date"
            value={date}
            onChange={e => setDate(e.target.value)}
            className="px-2 py-1.5 text-label leading-4"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-caption text-muted-foreground">Start</span>
          <InputBlock
            type="time"
            value={startTime}
            onChange={e => setStartTime(e.target.value)}
            className="px-2 py-1.5 text-label leading-4"
          />
        </label>
      </div>

      <div className="flex items-end gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-caption text-muted-foreground">Hours</span>
          <InputBlock
            type="number" min={0} step={1} value={hours}
            onChange={e => setHours(e.target.value)}
            className="w-20 px-2 py-1.5 text-label leading-4 tabular-nums"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-caption text-muted-foreground">Minutes</span>
          <InputBlock
            type="number" min={0} max={59} step={5} value={minutes}
            onChange={e => setMinutes(e.target.value)}
            className="w-20 px-2 py-1.5 text-label leading-4 tabular-nums"
          />
        </label>
        <div className="ml-auto flex items-baseline gap-1.5 pb-1.5 text-caption">
          <span className="text-muted-foreground">Duration</span>
          <span className="tabular-nums text-foreground/85">{humanDurationBlock(durationMs)}</span>
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <span
          className="text-caption text-muted-foreground"
          onMouseDown={(e) => { e.preventDefault(); noteRef.current?.focus() }}
        >Note (optional)</span>
        <div
          onMouseDown={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); noteRef.current?.focus() } }}
          className="cursor-text rounded-md border border-border/50 bg-background/60 px-2 py-1.5 text-label leading-4 text-foreground focus-within:border-border"
        >
          <InlineEditorBlock
            ref={noteRef}
            value={note}
            onChange={setNote}
            multiline
            submitOn="mod-enter"
            placeholder="Anything worth remembering later…"
            ariaLabel="Note"
            style={{ minHeight: `${2 * 1.625}em` }}
          />
        </div>
      </div>

      {tried && !isValid && (
        <div role="alert" className="text-caption text-warning">
          {!project.trim() ? 'Say which project or activity it was.' : startMs == null ? 'Give it a date and a start time.' : 'It needs at least a minute.'}
        </div>
      )}
      {error && (
        <div className="rounded-md border border-destructive-vivid/30 bg-destructive-vivid/10 px-2.5 py-1.5 text-caption text-destructive-strong">
          {error}
        </div>
      )}
    </div>
    </DialogBlock>
  )
}
