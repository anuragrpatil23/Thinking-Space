import type { ReactNode } from 'react'
import type { DebugDiskGroupBlock, DebugHostSnapshotBlock, DebugPartBlock } from '@/services/lego_blocks/units/debugHostSnapshotTypesBlock'
import { DEBUG_DISK_GROUPS_BLOCK, debugLargestItemsBlock, debugPartWordsBlock } from '@/services/lego_blocks/units/debugWordsBlock'
import { cn } from '@/lib/utils'

// The Debug panel's two lists: what runs and the memory each part really holds, and what is kept on disk.

const COLOR: Record<DebugPartBlock['kind'], string> = {
  graphics: 'bg-tone-violet-vivid',
  page: 'bg-tone-blue-vivid',
  main: 'bg-tone-teal-vivid',
  web: 'bg-tone-rose-vivid',
  started: 'bg-tone-brown-vivid',
  network: 'bg-tone-slate',
  helper: 'bg-tone-slate',
}

export function debugBytesBlock(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`
  if (bytes >= 1024 ** 2) return `${Math.round(bytes / 1024 ** 2)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

function Holdings({ title, total, note, children }: { title: string; total: string; note: string; children: ReactNode }) {
  return (
    <section className="rounded-control bg-muted/60 px-3 py-2.5">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-label font-semibold text-foreground">{title}</h3>
        <span className="text-heading font-semibold tabular-nums tracking-tight text-foreground">{total}</span>
      </div>
      <p className="mt-0.5 text-caption text-muted-foreground">{note}</p>
      {children}
    </section>
  )
}

export function DebugRunningBlock({ parts, memoryBytes, isMemoryExact }: Pick<DebugHostSnapshotBlock, 'parts' | 'memoryBytes' | 'isMemoryExact'>) {
  return (
    <Holdings
      title="Running now"
      total={`${isMemoryExact ? '' : 'about '}${debugBytesBlock(memoryBytes)}`}
      note={isMemoryExact ? 'The memory each part holds, as Activity Monitor counts it. Read every half minute.' : 'An estimate: what the parts share is counted once for each.'}
    >
      <div aria-hidden className="mt-2 flex h-2 gap-px overflow-hidden rounded-full bg-muted">
        {parts.map(part => <span key={part.pid} className={COLOR[part.kind]} style={{ width: `${(part.memoryBytes / Math.max(memoryBytes, 1)) * 100}%` }} />)}
      </div>
      <ul className="mt-1.5 divide-y divide-border/40">
        {parts.map(part => {
          const words = debugPartWordsBlock(part)
          return (
            <li key={part.pid} className="flex items-start gap-2.5 py-1.5">
              <span aria-hidden className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', COLOR[part.kind])} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-label font-medium text-foreground">{words.name}</p>
                <p className="truncate text-caption text-muted-foreground">{words.what} · process {part.pid}</p>
              </div>
              <div className="shrink-0 text-right tabular-nums">
                <p className="text-label font-medium text-foreground">{debugBytesBlock(part.memoryBytes)}</p>
                <p className="text-caption text-muted-foreground">
                  {part.peakBytes !== null && `most ${debugBytesBlock(part.peakBytes)} · `}{part.cpuPercent.toFixed(1)}% CPU
                </p>
              </div>
            </li>
          )
        })}
      </ul>
    </Holdings>
  )
}

function DiskGroup({ group, sites }: { group: DebugDiskGroupBlock; sites: ReadonlyMap<string, string> }) {
  // One folder says no more than its group does.
  const { shown, others, othersBytes } = debugLargestItemsBlock(group.items, sites)
  const isWorthOpening = (group.id === 'web' || group.id === 'vault') && group.items.length > 1
  return (
    <li className="py-1.5">
      <div className="flex items-baseline justify-between gap-3 text-label font-medium text-foreground">
        <span className="min-w-0 truncate">{DEBUG_DISK_GROUPS_BLOCK[group.id]}</span>
        <span className="shrink-0 tabular-nums">{debugBytesBlock(group.bytes)}</span>
      </div>
      {isWorthOpening && (
        <ul className="mt-0.5 pl-3 text-caption text-muted-foreground">
          {shown.map(({ name, bytes }) => (
            <li key={name} className="flex justify-between gap-3"><span className="min-w-0 truncate">{name}</span><span className="shrink-0 tabular-nums">{debugBytesBlock(bytes)}</span></li>
          ))}
          {others > 0 && <li className="flex justify-between gap-3"><span>{others} more</span><span className="tabular-nums">{debugBytesBlock(othersBytes)}</span></li>}
        </ul>
      )}
    </li>
  )
}

export function DebugDiskBlock({ disk, sites }: { disk: DebugHostSnapshotBlock['disk']; sites: ReadonlyMap<string, string> }) {
  const total = disk?.groups.reduce((sum, { bytes }) => sum + bytes, 0) ?? 0
  return (
    <Holdings title="Kept on disk" total={disk ? debugBytesBlock(total) : '…'} note={disk ? 'What the app keeps on this computer, and what it adds to your folder. Counted every five minutes.' : 'Counting. It takes a few seconds.'}>
      {disk && <ul className="mt-1.5 divide-y divide-border/40">{disk.groups.map(group => <DiskGroup key={group.id} group={group} sites={sites} />)}</ul>}
    </Holdings>
  )
}
