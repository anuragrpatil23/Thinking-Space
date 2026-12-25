import { useState } from 'react'
import type { useAiActivityBlock } from '@/components/lego_blocks/hooks/shared/useAiActivityBlock'
import type { useAiActivityDrillBlock } from '@/components/lego_blocks/hooks/shared/useAiActivityDrillBlock'
import type { ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import { ensureSessionDigestOrch } from '@/services/orchestrators/aiActivitySessionDigestOrch'

/** What the heatmap's own menu offers for the days picked: rarely used, so not buttons in its heading. */
export function useAiActivityHeatmapMenuBlock({ activity, drill }: {
  activity: ReturnType<typeof useAiActivityBlock>
  drill: ReturnType<typeof useAiActivityDrillBlock>
}): ContextMenuEntryBlock[] {
  // Bulk digest regeneration for whatever the heatmap has selected.
  //
  // `refresh: true` is the point: it bypasses both the cache and the settle
  // guard, which is right for a human asking for it and wrong for anything
  // automatic. Sequential rather than fanned out — the queue caps at two
  // anyway, and firing 200 promises at once only makes the queue view unreadable.
  const [regenState, setRegenState] = useState<{ done: number; total: number } | null>(null)
  async function regenerateDigestsForSelection() {
    const sessions = drill.chains.flatMap(c => c.sessions)
    if (sessions.length === 0) return
    setRegenState({ done: 0, total: sessions.length })
    try {
      for (let i = 0; i < sessions.length; i++) {
        await ensureSessionDigestOrch(sessions[i], { refresh: true }).catch(() => null)
        setRegenState({ done: i + 1, total: sessions.length })
      }
      activity.refresh()
    } finally {
      setRegenState(null)
    }
  }

  const rangeStart = activity.customRange?.startIso ?? activity.startIso
  const rangeEnd = activity.customRange?.endIso ?? activity.endIso
  const wholeRangeSelected =
    drill.source === 'heatmap' &&
    drill.range?.startIso === rangeStart &&
    drill.range?.endIso === rangeEnd
  const label = activity.customRange?.label ?? activity.preset
  const sittingCount = drill.chains.reduce((n, c) => n + c.sessions.length, 0)
  return [
    sittingCount > 0 && {
      key: 'regenerate-digests',
      label: regenState
        ? `Regenerating ${regenState.done}/${regenState.total}…`
        : `Regenerate ${sittingCount} sitting digest${sittingCount === 1 ? '' : 's'} for ${drill.title}`,
      disabled: Boolean(regenState),
      onClick: () => { void regenerateDigestsForSelection() },
    },
    {
      key: 'select-all-days',
      label: wholeRangeSelected
        ? 'Clear the range drill'
        : `Select every day in ${label}`,
      onClick: () => {
        if (wholeRangeSelected) {
          drill.clear()
        } else {
          drill.pickRange({ startIso: rangeStart, endIso: rangeEnd }, 'heatmap')
        }
      },
    },
  ].filter(Boolean) as ContextMenuEntryBlock[]
}
