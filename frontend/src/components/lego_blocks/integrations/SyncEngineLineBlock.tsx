// The sidebar's last line and its sheet for anything that syncs with a sync engine: how fresh
// things are in a few words, a button, and behind them every kind of data with what failed, what
// is coming in, and a way to fetch any of it. Everything shown is read off the engine
// (syncEngineViewBlock); an owner gives only its words, and tabs of the sheet that are its own.
import { useState, type ReactNode } from 'react'
import { SyncLineBlock } from '@/components/lego_blocks/units/ui/SyncSheetPartsBlock'
import { SyncPanelBlock } from '@/components/lego_blocks/units/ui/SyncPanelBlock'
import { type WorkspaceSegmentedOptionBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { syncDatasetRowBlock, syncHeadlineBlock, syncNowhereBlock, syncRecentGroupsBlock, type SyncWordsBlock } from '@/components/lego_blocks/units/syncEngineViewBlock'
import type { SyncSnapshotBlock } from '@/services/orchestrators/syncEngineOrch'
import type { SyncAskBlock, SyncScopeBlock } from '@/services/lego_blocks/units/syncPlanBlock'

/** What the line asks of an engine: any engine has it, whatever its things are. */
export interface SyncEngineControlsBlock {
  syncNow(scope: SyncScopeBlock): Promise<unknown>
  sync(ask: SyncAskBlock): Promise<unknown>
  stop(): void
}

export interface SyncLineTabBlock extends WorkspaceSegmentedOptionBlock<string> { content: ReactNode }

export default function SyncEngineLineBlock({ engine, snap, words, action, extraTabs = [], leaveOut = [], place }: {
  engine: SyncEngineControlsBlock
  snap: SyncSnapshotBlock
  words: SyncWordsBlock
  /** The line's button; "Sync" when left out */
  action?: { label: string; title: string }
  /** Tabs of the sheet with their own content (an account's details) */
  extraTabs?: SyncLineTabBlock[]
  /** Kinds of data shown somewhere else (in an extra tab) */
  leaveOut?: string[]
  /** Hold what is open yourself, to open the sheet from elsewhere on the page */
  place?: { open: boolean; onOpenChange: (open: boolean) => void; tab: string; onTabChange: (tab: string) => void }
}) {
  const [ownOpen, setOwnOpen] = useState(false)
  const [ownTab, setOwnTab] = useState('yours')
  const { open, onOpenChange, tab, onTabChange } = place ?? { open: ownOpen, onOpenChange: setOwnOpen, tab: ownTab, onTabChange: setOwnTab }
  if (snap.datasets.length === 0 || (!snap.ready && !snap.problem)) return null

  const { lists } = words
  const [, many] = words.things
  const head = syncHeadlineBlock(snap, words)
  // The button's scope; with one list, everything, jobs too
  const own: SyncScopeBlock = lists ? 'yours' : 'everyone'
  const extra = extraTabs.find(t => t.value === tab)
  const scope: SyncScopeBlock = lists && tab !== 'everyone' ? 'yours' : 'everyone'
  const shown = snap.datasets.filter(d => !leaveOut.includes(d.id)
    && (!lists ? d.everyone.total > 0 || d.nothing.ids.length > 0 : scope === 'yours' ? d.yours.total > 0 || d.nothing.ids.length > 0 : d.everyone.total > d.yours.total))
  const options: Array<WorkspaceSegmentedOptionBlock<string>> = [
    ...(lists ? [
      { value: 'yours', label: lists.yours, count: snap.things.yours },
      { value: 'everyone', label: lists.everyone, count: snap.things.everyone },
    ] : [{ value: 'yours', label: many[0].toUpperCase() + many.slice(1), count: snap.things.everyone }]),
    ...extraTabs.map(({ content: _content, ...option }) => option),
  ]

  return (
    <SyncLineBlock
      tone={head.tone}
      text={head.short}
      title={`${head.sub} Open for every kind of data.`}
      share={head.progress}
      open={open}
      onOpenChange={onOpenChange}
      action={{
        label: action?.label ?? 'Sync',
        title: snap.canSync ? action?.title ?? `Bring your ${many} up to date now` : 'Fetching needs the desktop app',
        disabled: !snap.canSync || head.busy,
        spinning: head.busy,
        onClick: () => { void engine.syncNow(own) },
      }}
      sheet={(anchor, close) => (
        <SyncPanelBlock
          anchor={anchor}
          onClose={close}
          tone={head.tone}
          headline={head.text}
          sub={head.sub}
          progress={head.progress}
          stop={{ title: `End this sync after the ${many} being fetched; the rest stays due`, onClick: () => engine.stop() }}
          tabs={options.length > 1 ? { label: 'What to sync', options, value: extra ? extra.value : scope === 'yours' || !lists ? 'yours' : 'everyone', onChange: onTabChange } : undefined}
          action={extra ? undefined : {
            label: lists ? `Sync ${lists[scope].toLowerCase()}` : 'Sync everything',
            title: lists ? `What is due or failed: ${lists[scope].toLowerCase()}` : 'What is due or failed, and what runs only when you ask',
            disabled: !snap.canSync,
            onClick: () => { void engine.syncNow(scope) },
          }}
          rows={shown.map(v => syncDatasetRowBlock(v, snap, scope, words, (ids) => { void engine.sync({ scope, mode: 'force', datasets: [v.id], ...(ids ? { ids } : {}) }) }))}
          nowhere={lists && scope === 'everyone' ? [] : syncNowhereBlock(snap, (datasets, ids) => { void engine.sync({ scope, mode: 'force', datasets, ids }) })}
          notices={[...snap.notices, ...snap.away]}
          recent={{ heading: snap.run ? 'Coming in' : 'Last came in', empty: 'Nothing yet. What is fetched shows here, with what was saved.', groups: syncRecentGroupsBlock(snap, scope === 'yours') }}
        >
          {extra?.content}
        </SyncPanelBlock>
      )}
    />
  )
}
