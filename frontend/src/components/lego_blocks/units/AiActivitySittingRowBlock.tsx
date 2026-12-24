import { PRESS_BY_KEYS_BLOCK } from '@/services/lego_blocks/units/keyPressBlock'
import { HoldActionsBlock } from '@/components/lego_blocks/units/ui/HoldActionsBlock'
import ChipBadgeBlock from '@/components/lego_blocks/units/ChipBadgeBlock'
import ThinkingOrbBlock from '@/components/lego_blocks/units/ThinkingOrbBlock'
import { chainAgentNameBlock, chainDurationBlock, chainSpawnedByBlock } from '@/components/lego_blocks/units/aiActivityChainTextBlock'
import { getProjectColor } from '@/components/lego_blocks/units/aiActivityColorsBlock'
import { ProjectColorNameBlock } from '@/components/lego_blocks/units/ui/ProjectColorMarkBlock'
import { useChainDigestBlock } from '@/components/lego_blocks/hooks/units/useChainDigestBlock'
import { cn } from '@/lib/utils'
import { isLiveBlock } from '@/services/lego_blocks/units/aiActivityLivenessBlock'
import { isManualSource, type ActivityChain } from '@/services/lego_blocks/units/aiActivityParserBlock'
import { projectLabelBlock } from '@/services/lego_blocks/units/projectRegistryBlock'
import { formatTabCountBlock, formatTabTimeBlock } from '@/services/lego_blocks/units/tabFormatBlock'

function fmtSpan(startIso: string, endIso: string): string {
  const a = formatTabTimeBlock(startIso)
  const b = formatTabTimeBlock(endIso)
  if (a === b) return a
  // If the end is on a later calendar day, suffix the end with +Nd so it's
  // unambiguous the session crossed midnight (or multiple). Otherwise "4:48pm–
  // 9:14am" reads like a 16-hour single sitting when it's really "started at
  // 4:48pm, came back the next morning."
  const sd = new Date(startIso)
  const ed = new Date(endIso)
  const startDay = Date.UTC(sd.getFullYear(), sd.getMonth(), sd.getDate())
  const endDay = Date.UTC(ed.getFullYear(), ed.getMonth(), ed.getDate())
  const dayDelta = Math.round((endDay - startDay) / 86_400_000)
  if (dayDelta > 0) return `${a}–${b} +${dayDelta}d`
  return `${a}–${b}`
}

/** One sitting in the day's table. */
export default function AiActivitySittingRowBlock({ chain, isDark, stacked, isExpanded, isHighlighted, isSelected, canPeek, zoomsGraph, onPress, onPeek, onNear, onMenu }: {
  chain: ActivityChain
  isDark: boolean
  /** A phone page: the row is a grid of three lines, not five cells side by side. */
  stacked: boolean
  isExpanded: boolean
  /** Of the project that is picked. */
  isHighlighted: boolean
  /** The graph shows this sitting. */
  isSelected: boolean
  /** A press with ⌘ or Ctrl opens the graph beside the page. */
  canPeek: boolean
  /** A press also moves the graph on screen. */
  zoomsGraph: boolean
  onPress: (chain: ActivityChain) => void
  onPeek: (chain: ActivityChain) => void
  /** The pointer is over a row that can open the graph. */
  onNear: () => void
  onMenu: (chain: ActivityChain, at: { x: number; y: number }) => void
}) {
  const color = getProjectColor(chain.project, isDark)
  const isManual = isManualSource(chain.source)
  const agentName = chainAgentNameBlock(chain)
  const spawnedBy = chainSpawnedByBlock(chain)
  return (
    <tr
      className={cn(
        'transition-colors hover:bg-foreground/[0.04]',
        // No lines between rows: the times and the projects' colours carry them, all equally tall.
        !stacked && 'h-8 [@media(pointer:coarse)]:h-11',
        // Stacked: the row is a two-column grid and each cell is
        // placed by line, whatever its order in the markup.
        stacked && 'border-b border-border/20 last:border-0 grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-1 px-3 py-2.5',
        isExpanded && 'bg-foreground/[0.04]',
      )}
      style={{
        ...(isHighlighted ? { background: color.chipBg } : undefined),
        // Ember left-rail marks the chain driving the graph lens.
        ...(isSelected ? { boxShadow: 'inset 3px 0 0 #FF9E3D' } : undefined),
      }}
      onClick={(e) => {
        if (canPeek && !isManual && (e.metaKey || e.ctrlKey)) {
          e.preventDefault()
          onPeek(chain)
          return
        }
        onPress(chain)
      }}
      // On every row: a menu that some rows lack teaches people that it is not there.
      onContextMenu={(e) => {
        e.preventDefault()
        // A canvas this may lie on has a menu of its own, which would open over this one.
        e.stopPropagation()
        onMenu(chain, { x: e.clientX, y: e.clientY })
      }}
      onMouseEnter={canPeek && !isManual ? onNear : undefined}
      title={
        zoomsGraph
          ? 'Zoom the graph to the notes this session touched'
          : canPeek
            ? '⌘-click to open in graph · right-click for more'
            : undefined
      }
    >
      <td
        className={cn(
          'whitespace-nowrap tabular-nums',
          stacked
            ? 'col-start-1 row-start-3 text-caption text-muted-foreground'
            : 'px-3 py-1.5 text-foreground/80',
        )}
      >
        {fmtSpan(chain.startedIso, chain.endedIso)}
      </td>
      <td
        className={cn(
          'whitespace-nowrap text-right tabular-nums',
          stacked
            ? 'col-start-2 row-start-1 text-body text-foreground/80'
            : 'px-3 py-1.5 text-foreground/70',
        )}
      >
        {chainDurationBlock(chain.startedIso, chain.endedIso, chain.activeDurationMs ?? 0)}
      </td>
      <td
        className={
          stacked ? 'col-start-1 row-start-1 min-w-0 text-body font-medium' : 'px-3 py-1.5'
        }
      >
        <span className="flex items-center gap-1.5">
          {/* Agents' rows get a hollow dot and a quiet label — the
              same mark wherever agent time is drawn. */}
          <span
            className="h-1.5 w-1.5 shrink-0 rounded-full"
            style={
              chain.actor === 'agent'
                ? { boxShadow: `inset 0 0 0 1px ${color.stroke}` }
                : { background: color.stroke }
            }
          />
          <ProjectColorNameBlock project={chain.project} className="truncate" title={projectLabelBlock(chain.project)}>{projectLabelBlock(chain.project)}</ProjectColorNameBlock>
          {chain.actor === 'agent' && (
            // The agent's own name where the session has one;
            // the bare word otherwise.
            <span
              className="min-w-0 max-w-[9rem] shrink truncate text-micro text-muted-foreground/70"
              title={
                agentName
                  ? `Agent ${agentName}${spawnedBy ? ` · spawned by ${spawnedBy}` : ''}`
                  : 'Work another session or a launcher asked for'
              }
            >
              {agentName ?? 'agent'}
            </span>
          )}
        </span>
      </td>
      <td
        className={cn(
          'whitespace-nowrap text-right tabular-nums',
          stacked
            ? 'col-start-2 row-start-3 text-caption text-muted-foreground'
            : 'px-3 py-1.5 text-foreground/80',
        )}
      >
        {isManual ? (
          stacked ? null : <span className="text-muted-foreground/50">—</span>
        ) : stacked ? (
          formatTabCountBlock(chain.msgCount, 'message')
        ) : (
          chain.msgCount
        )}
      </td>
      <TopicCell
        stacked={stacked}
        chain={chain}
        isReconstructed={chain.sessions.every(s => s.reconstructed)}
        isExpanded={isExpanded}
        isLive={isLiveBlock(chain.endedIso ?? chain.startedIso)}
      />
    </tr>
  )
}

/** The sitting's title, once a model has written one; until then the first message, a little paler. */
function TopicCell({
  chain,
  isReconstructed,
  isLive,
  isExpanded,
  stacked = false,
}: {
  /** Row is a stacked grid (phone): the topic takes its own full-width line
   *  and may run to two lines instead of truncating at one. */
  stacked?: boolean
  chain: ActivityChain
  isReconstructed: boolean
  isExpanded: boolean
  /** Session is still being worked in, so no digest can exist for it yet. */
  isLive: boolean
}) {
  const { title, summary, isAi, loading } = useChainDigestBlock(chain)
  // A live row is degraded for a reason the cell can otherwise not state: the
  // digest orchestrator refuses to summarise an unsettled session, so `title`
  // here is the raw first message while every settled neighbour shows a real
  // AI title. The `rebuilt` badge beside it explains the other degraded case;
  // this is the third, and it had no mark at all.
  const tooltip = isLive
    ? `Still going — the summary is written once the session has been quiet for a few minutes.\n\n(opened with: ${chain.topic})`
    : isAi
      ? summary
        ? `${title}\n\n${summary}\n\n(original: ${chain.topic})`
        : `${title}\n\n(original: ${chain.topic})`
      : chain.topic
  return (
    <td
      className={
        stacked
          ? 'col-span-2 row-start-2 min-w-0 text-body leading-snug text-foreground/70'
          : 'max-w-0 px-3 py-1.5 text-foreground/70'
      }
      title={tooltip}
    >
      {/* The orb's canvas carries `display: block` as an inline style, which
          the package sets and no class can override — dropped straight into
          the cell it therefore takes a line of its own and pushes the title
          down, which is exactly what it did until this row became a flex
          line. `min-w-0` on the row plus `truncate` on the title span keeps
          the ellipsis behaviour the `max-w-0` cell relies on; truncating the
          <td> itself cannot work once its content is a flex container. */}
      <div className="flex min-w-0 items-center gap-1.5">
        <HoldActionsBlock of={title} className="-my-1" />
        {isLive && (
          <ThinkingOrbBlock
            state="weaving"
            label="Session still live — summary pending"
          />
        )}
        {isReconstructed && (
          <ChipBadgeBlock
            tone="warn"
            size="sm"
            title="Rebuilt from the prompt history log — the original transcript was deleted by Claude Code's cleanup. Times and prompt counts are real; tokens and assistant turns are gone."
          >
            Rebuilt
          </ChipBadgeBlock>
        )}
        {/* The row opens the session: its name says so, and the keyboard opens it there. */}
        <span {...PRESS_BY_KEYS_BLOCK} aria-expanded={isExpanded} className={cn(stacked ? 'line-clamp-2' : 'truncate', isAi && 'text-foreground/85')}>{title}</span>
        {loading && (
          <span className="shrink-0 text-micro text-muted-foreground/60">
            …
          </span>
        )}
      </div>
    </td>
  )
}
