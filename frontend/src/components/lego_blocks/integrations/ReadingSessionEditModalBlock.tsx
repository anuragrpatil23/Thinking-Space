import { humanDurationBlock } from '@/services/lego_blocks/units/localDateBlock'
import { useMemo, useState } from 'react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { isReadingSessionEditableBlock } from '@/components/lego_blocks/units/aiActivityChainTextBlock'
import { DialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'
import type { ActivityChain, ParsedSession } from '@/services/lego_blocks/units/aiActivityParserBlock'
import { editThinkingspaceReadingRecord } from '@/services/lego_blocks/integrations/thinkingspaceReadingBlock'
import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { BannerBlock, StateLineBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { InputBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'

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

/** The record this form is about: the last document read in the row. A row holds all work on a
 *  project, so also other documents and talks with an AI, which this form says nothing of. */
function lastReadIn(chain: ActivityChain): ParsedSession | null {
  return chain.sessions
    .filter(s => isReadingSessionEditableBlock(s.source))
    .reduce<ParsedSession | null>((last, s) => (!last || Date.parse(s.startedIso) >= Date.parse(last.startedIso) ? s : last), null)
}

/** How many other records of the same document, in the same row too, go into this one when it is saved with these times. */
function countAbsorbed(target: ParsedSession, startMs: number, endMs: number, dayChains: ActivityChain[]): number {
  return dayChains.flatMap(c => c.sessions).filter(s =>
    s.sessionId !== target.sessionId
    && s.source === target.source
    && s.readingFilePath === target.readingFilePath
    && Date.parse(s.startedIso) <= endMs + ABSORB_GRACE_MS
    && Date.parse(s.endedIso ?? s.startedIso) >= startMs - ABSORB_GRACE_MS).length
}

export default function ReadingSessionEditModalBlock({
  chain,
  dayChains,
  onClose,
  onSaved,
}: Props) {
  const target = useMemo(() => lastReadIn(chain), [chain])
  const initialStart = Date.parse(target?.startedIso ?? chain.startedIso)
  const initialEnd = Date.parse(target?.endedIso ?? target?.startedIso ?? chain.endedIso)
  const initialPages = target?.userMsgCount ?? 1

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
    if (!target || !isValid || startMs == null || endMs == null) return 0
    return countAbsorbed(target, startMs, endMs, dayChains)
  }, [target, dayChains, isValid, startMs, endMs])

  // Esc and a click outside are DialogBlock's (and do nothing while saving).

  const handleSave = async () => {
    if (!isValid || startMs == null || endMs == null) return
    setSaving(true)
    setError(null)
    const key = target?.sessionId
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
      description={target?.topic ?? chain.project}
      width={448}
      busy={saving}
      onClose={onClose}
      onSubmit={() => { if (isValid && !saving) void handleSave() }}
      footer={(
        <>
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="submit" disabled={!saving && !isValid} busy={saving}>Save</Button>
        </>
      )}
    >
    <div className="space-y-3 text-label leading-4">
      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-caption text-muted-foreground">Start</span>
          <InputBlock
            type="datetime-local"
            value={startStr}
            onChange={e => setStartStr(e.target.value)}
            className="px-2 py-1.5 text-label leading-4"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-caption text-muted-foreground">End</span>
          <InputBlock
            type="datetime-local"
            value={endStr}
            onChange={e => setEndStr(e.target.value)}
            className="px-2 py-1.5 text-label leading-4"
          />
        </label>
      </div>

      <label className="flex flex-col gap-1">
        <span className="text-caption text-muted-foreground">Pages</span>
        <InputBlock
          type="number"
          min={1}
          step={1}
          value={pages}
          onChange={e => setPages(e.target.value)}
          className="w-24 px-2 py-1.5 text-label leading-4 tabular-nums"
        />
      </label>

      <div className="flex items-baseline justify-between rounded-control bg-muted/60 px-2.5 py-1.5 text-caption">
        <span className="text-muted-foreground">Duration</span>
        <span className="tabular-nums text-foreground/85">{humanDurationBlock(durationMs)}</span>
      </div>

      {absorbCount > 0 && isValid && (
        <BannerBlock tone="warn">
          Absorbs {absorbCount} other {absorbCount === 1 ? 'record' : 'records'} of <em>{target?.topic}</em> on save.
        </BannerBlock>
      )}

      {!isValid && (
        <StateLineBlock kind="failed" inline>End must be at least one minute after start.</StateLineBlock>
      )}

      {error && (
        <BannerBlock tone="bad" title={error} />
      )}
    </div>
    </DialogBlock>
  )
}
