import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { appendReadingSpan } from '@/services/lego_blocks/integrations/thinkingspaceReadingBlock'
import {
  setReadingLiveStateBlock,
  traceReadingBlock,
} from '@/services/lego_blocks/units/readingTraceBlock'
import {
  JOURNAL_CHECKPOINT_INTERVAL_MS,
  checkpointReadingJournalBlock,
  clearReadingJournalEntryBlock,
} from '@/services/lego_blocks/units/readingJournalBlock'
import {
  createPendingReadingAttentionBlock,
  creditReadingAttentionBlock,
  isReadingSittingBreakBlock,
  isReportableAttentionBlock,
  suspendReadingAttentionBlock,
  type ReadingAttentionStateBlock,
} from '@/services/lego_blocks/units/readingAttentionBlock'
import {
  readingTitleFromPathBlock,
  type ThinkingspaceReadingRecord,
  type ThinkingspaceReadingSource,
} from '@/services/lego_blocks/units/thinkingspaceReadingParserBlock'
import { addPowerSpentBlock, watchDevicePowerBlock, type PowerSpentBlock } from '@/services/lego_blocks/units/devicePowerBlock'
import { createReadingWhereBlock, type ReadingWhereSamplersBlock } from '@/components/lego_blocks/units/readingWhereBlock'

export interface ReadingSittingOptionsBlock extends ReadingWhereSamplersBlock {
  /** Document uuid from frontmatter, when it has one. */
  uuid?: string | null
  /**
   * The surface's own reasons for the `attending` it passed, recorded with
   * every sitting boundary.
   *
   * `attending` arrives here as a single boolean, so a sitting that restarted
   * and one that never ended are the same line in the trace. Two records
   * sharing a boundary millisecond prove the effect re-ran; only these say
   * which input moved — a reload flipping `loading`, an edit, a pane going
   * inactive, a surface leaving the screen.
   */
  inputs?: Record<string, unknown>
  /** The record's title, when the file name is not one (a feed article's
   *  cached file is named by its id; its headline is the title). */
  title?: string
}

// Journal first, synchronously, then attempt the vault. If the app dies
// between the two the next launch drains it; if the vault takes it, the
// journal entry is forgotten.
function emitRecordBlock(record: ThinkingspaceReadingRecord): void {
  checkpointReadingJournalBlock(record)
  // Fire-and-forget: the writer is module-level and serialized, so it
  // outlives the component's unmount.
  void appendReadingSpan(getVaultFS(), record).then(durable => {
    if (durable) clearReadingJournalEntryBlock(record.key)
  })
}

/** One document being read, from the moment it holds the foreground until it
    lets go: which signs of presence are credited, when one sitting ends and
    the next begins, and the record each leaves. Hears nothing itself
    (useReadingAttentionBlock does), and has no clock running. */
export function createReadingSittingBlock(path: string, source: ThinkingspaceReadingSource, getOptions: () => ReadingSittingOptionsBlock) {
  const position = createReadingWhereBlock(source, getOptions)
  let state: ReadingAttentionStateBlock | null = null
  let lastCheckpoint = 0
  let battery: PowerSpentBlock | null = null
  watchDevicePowerBlock()

  // Armed and waiting, holding no time, until the first sign of presence.
  let signals = 0

  const trace = (outcome: 'sitting-started' | 'sitting-ended', more: { activeMs?: number; detail?: string } = {}) => traceReadingBlock({
    outcome, path, ...more, inputs: { ...getOptions().inputs, attending: true, hasForeground: true },
  })

  const startSitting = () => {
    state = createPendingReadingAttentionBlock()
    position.reset()
    battery = null
    lastCheckpoint = 0
    signals = 0
  }

  const publishLive = () => {
    const firstMs = state?.firstEventMs ?? null
    setReadingLiveStateBlock({
      measuring: true,
      path,
      source,
      startedAt: firstMs === null ? null : new Date(firstMs).toISOString(),
      awaitingFirstSignal: firstMs === null,
      activeMs: state?.creditedMs ?? 0,
      signals,
      stations: position.stations(),
    })
  }

  startSitting()
  trace('sitting-started')
  // Publish immediately: an empty panel was ambiguous between "never started"
  // and "started, nothing yet", and now those are genuinely different states.
  publishLive()

  /**
   * The finished sitting, or null when it never became one.
   *
   * Bounds come from the sitting's own observations — first signal to last —
   * never from now. A record that ended at `Date.now()` was claiming the
   * unobserved tail between the last scroll and whatever closed the document,
   * which is how a book left open overnight produced a 945-minute span.
   */
  const buildRecord = (opts: { silent?: boolean } = {}): ThinkingspaceReadingRecord | null => {
    if (!state || state.firstEventMs === null || state.lastEventMs === null) return null
    const creditedMs = state.creditedMs
    if (!isReportableAttentionBlock(creditedMs)) {
      if (!opts.silent) traceReadingBlock({ outcome: 'below-floor', path, activeMs: creditedMs })
      return null
    }
    const startMs = state.firstEventMs
    const endMs = state.lastEventMs
    const where = position.finish(endMs)
    const { uuid, title } = getOptions()
    return {
      key: `${source}|${path}|${startMs}`,
      source,
      filePath: path,
      ...(uuid ? { uuid } : {}),
      title: title || readingTitleFromPathBlock(path),
      method: 'measured',
      startMs,
      endMs,
      activeMs: creditedMs,
      recordedAt: Date.now(),
      ...(where ? { where } : {}),
      ...(battery ? { battery } : {}),
    }
  }

  const creditAt = (at: number) => {
    // A gap wider than the ceiling is not a quiet stretch of reading, it is
    // two sittings with an absence between them. Closing the first one here —
    // retroactively, at the last thing it observed — is what keeps a document
    // left open across a night from swallowing the next day's reading into a
    // span filed under yesterday.
    const previous = state
    if (previous && isReadingSittingBreakBlock(previous, at)) {
      const record = buildRecord()
      trace('sitting-ended', { activeMs: previous.creditedMs, detail: 'idle break' })
      if (record) emitRecordBlock(record)
      startSitting()
    }

    signals += 1
    battery = addPowerSpentBlock(battery)
    if (state) state = creditReadingAttentionBlock(state, at)
    publishLive()
    // Write-ahead: the span so far goes somewhere synchronous, so a memory
    // kill or force-quit costs the last few seconds rather than the sitting.
    // Throttled — this is a main-thread localStorage write.
    if (at - lastCheckpoint >= JOURNAL_CHECKPOINT_INTERVAL_MS) {
      lastCheckpoint = at
      const snapshot = buildRecord({ silent: true })
      if (snapshot) checkpointReadingJournalBlock(snapshot)
    }
    position.credit(at)
  }

  /**
   * Leaving freezes the clock. It does *not* credit.
   *
   * The old version credited the gap up to the moment of leaving, on the
   * theory that you were reading right until you switched away. That holds
   * for a document you close when you finish and fails for one sitting open
   * in a pane while you work elsewhere — where it minted up to five minutes
   * on every app switch, for a document nobody had looked at. In Electron a
   * window that is blurred but still visible never fires visibilitychange,
   * so `blur` is the only event that catches switching to another app.
   */
  const leave = () => {
    if (state) state = suspendReadingAttentionBlock(state)
    position.suspend()
  }

  // Flush without ending the sitting. Closing a window does not reliably
  // unmount React, so without this the last sitting of every session — the
  // one that ends by quitting — would be lost silently. The key is stable,
  // so the real close merges over this row rather than duplicating it, and
  // mergeReadingRecordsBlock keeps whichever measured more attention.
  // Nothing is credited here: a flush is not a sign that anyone was reading.
  const flush = () => {
    const record = buildRecord()
    if (record) emitRecordBlock(record)
  }

  /** The document closed, or is no longer the one being read. */
  const end = () => {
    const record = buildRecord()
    trace('sitting-ended', { activeMs: state?.creditedMs ?? 0 })
    state = null
    setReadingLiveStateBlock(null)
    if (record) emitRecordBlock(record)
  }

  return { creditAt, sampleScroll: position.sampleScroll, leave, flush, end }
}
