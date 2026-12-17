import { useMemo, useState } from 'react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { DialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'
import type { ActivityChain, ActivitySource } from '@/services/lego_blocks/units/aiActivityParserBlock'
import { editThinkingspaceReadingRecord } from '@/services/lego_blocks/integrations/thinkingspaceReadingBlock'
import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'

// Same-source same-doc rows that overlap the edited window with this much
// grace on each side will be absorbed on save. Mirrors the backend constants
// in thinkingspaceReadingBlock.ts so the live
// preview matches what actually happens.
const ABSORB_GRACE_MS = 5 * 60_000

interface Props {
  /** Chain being edited (one row in the day table). */
  chain: ActivityChain
  /** Every chain visible in the current day drill — used to compute the live
   *  "absorbs N records" preview. Caller passes the same array it renders. */
  dayChains: ActivityChain[]
  onClose: () => void
  /** Called after a successful save; the caller refreshes the activity data. */
  onSaved: (info: { absorbed: number }) => void
}

/** Format an epoch-ms timestamp for an <input type="datetime-local">. The
 *  input element expects "YYYY-MM-DDTHH:MM" in *local* time without TZ. */
function msToLocalInput(ms: number): string {
  const d = new Date(ms)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function localInputToMs(s: string): number | null {
  if (!s) return null
  const ms = Date.parse(s)
  return Number.isFinite(ms) ? ms : null
}

function fmtDurationMs(ms: number): string {
  if (ms <= 0) return '0m'
  const totalMin = Math.round(ms / 60_000)
  const h = Math.floor(totalMin / 60)
  const m = totalMin % 60
  if (h === 0) return `${m}m`
  if (m === 0) return `${h}h`
  return `${h}h ${m}m`
}

/** Pick the most-recent underlying session in a chain. For reading chains
 *  this is the one our edit IPC targets — extending it absorbs the earlier
 *  fragments rather than the other way around. */
function pickTargetSession(chain: ActivityChain) {
  return [...chain.sessions].sort(
    (a, b) => Date.parse(b.startedIso) - Date.parse(a.startedIso),
  )[0] ?? chain.sessions[0]
}

/** Count chains in the day that would be absorbed if the user saved with
 *  [startMs, endMs]. Approximate — uses chain.project as a stand-in for
 *  documentId/filePath since same-doc records share a cleaned project name.
 *  The backend re-checks against the true id, so this preview can only
 *  over-count slightly (e.g. two different books with identical titles). */
function countAbsorbedChains(
  target: ActivityChain,
  startMs: number,
  endMs: number,
  dayChains: ActivityChain[],
): number {
  const winStart = startMs - ABSORB_GRACE_MS
  const winEnd = endMs + ABSORB_GRACE_MS
  let n = 0
  for (const c of dayChains) {
    if (c.key === target.key) continue
    if (c.source !== target.source) continue
    if (c.project !== target.project) continue
    const s = Date.parse(c.startedIso)
    const e = Date.parse(c.endedIso)
    if (s <= winEnd && e >= winStart) n += 1
  }
  return n
}

const SUPPORTED_SOURCES: ReadonlySet<ActivitySource> = new Set<ActivitySource>([
  'reading-md',
  'reading-draw',
  'reading-pdf',
  'reading-epub',
  'working-app',
])

export function isReadingSessionEditableBlock(source: ActivitySource): boolean {
  return SUPPORTED_SOURCES.has(source)
}

export default function ReadingSessionEditModalBlock({
  chain,
  dayChains,
  onClose,
  onSaved,
}: Props) {
  const target = useMemo(() => pickTargetSession(chain), [chain])
  const initialStart = Date.parse(target.startedIso)
  const initialEnd = Date.parse(target.endedIso ?? target.startedIso)
  const initialPages = chain.msgCount

  const [startStr, setStartStr] = useState(() => msToLocalInput(initialStart))
  const [endStr, setEndStr] = useState(() => msToLocalInput(initialEnd))
  const [pages, setPages] = useState<string>(() => String(Math.max(1, initialPages)))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const startMs = localInputToMs(startStr)
  const endMs = localInputToMs(endStr)
  const pagesNum = Math.max(1, parseInt(pages, 10) || 1)

  const isValid = startMs != null && endMs != null && endMs - startMs >= 60_000

  const absorbCount = useMemo(() => {
    if (!isValid || startMs == null || endMs == null) return 0
    return countAbsorbedChains(chain, startMs, endMs, dayChains)
  }, [chain, dayChains, isValid, startMs, endMs])

  // Esc and a click outside are DialogBlock's (and do nothing while saving).

  const handleSave = async () => {
    if (!isValid || startMs == null || endMs == null) return
    setSaving(true)
    setError(null)
    const key = target.sessionId
    if (!key) {
      setError('Missing record id for this session — cannot edit.')
      setSaving(false)
      return
    }
    try {
      const result = await editThinkingspaceReadingRecord(getVaultFS(), {
        key, startMs, endMs, pages: pagesNum,
      })
      if (!result.ok) {
        setError('Could not save the edit. The record may have been removed.')
        setSaving(false)
        return
      }
      onSaved({ absorbed: result.absorbed })
    } catch {
      setError('Save failed unexpectedly.')
      setSaving(false)
    }
  }

  const durationMs = isValid && startMs != null && endMs != null ? endMs - startMs : 0

  return (
    <DialogBlock
      title="Edit reading session"
      description={chain.project}
      width={448}
      busy={saving}
      onClose={onClose}
      onSubmit={() => { if (isValid && !saving) void handleSave() }}
      footer={(
        <>
          <Button type="button" size="sm" variant="ghost" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="submit" size="sm" disabled={!isValid || saving}>{saving ? 'Saving…' : 'Save'}</Button>
        </>
      )}
    >
    <div className="space-y-3 text-xs">
      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-micro uppercase tracking-[0.1em] text-muted-foreground">Start</span>
          <input
            type="datetime-local"
            value={startStr}
            onChange={e => setStartStr(e.target.value)}
            className="rounded-md border border-border/50 bg-background/60 px-2 py-1.5 text-xs text-foreground focus:border-border focus:outline-none"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-micro uppercase tracking-[0.1em] text-muted-foreground">End</span>
          <input
            type="datetime-local"
            value={endStr}
            onChange={e => setEndStr(e.target.value)}
            className="rounded-md border border-border/50 bg-background/60 px-2 py-1.5 text-xs text-foreground focus:border-border focus:outline-none"
          />
        </label>
      </div>

      <label className="flex flex-col gap-1">
        <span className="text-micro uppercase tracking-[0.1em] text-muted-foreground">Pages</span>
        <input
          type="number"
          min={1}
          step={1}
          value={pages}
          onChange={e => setPages(e.target.value)}
          className="w-24 rounded-md border border-border/50 bg-background/60 px-2 py-1.5 text-xs text-foreground tabular-nums focus:border-border focus:outline-none"
        />
      </label>

      <div className="flex items-baseline justify-between rounded-md border border-border/30 bg-background/40 px-2.5 py-1.5 text-caption">
        <span className="text-muted-foreground">Duration</span>
        <span className="tabular-nums text-foreground/85">{fmtDurationMs(durationMs)}</span>
      </div>

      {absorbCount > 0 && isValid && (
        <div className="rounded-md border border-warning-vivid/30 bg-warning-vivid/10 px-2.5 py-1.5 text-caption text-warning-strong">
          Absorbs {absorbCount} other {absorbCount === 1 ? 'record' : 'records'} of <em>{chain.project}</em> on save.
        </div>
      )}

      {!isValid && (
        <div className="text-caption text-warning">
          End must be at least one minute after start.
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
