import { useEffect, useRef, useState, type ComponentType, type DragEvent, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import {
  PHONE_LIST_ICON_CLASS_BLOCK,
  PhoneLargeTitleBlock,
  PhoneListGroupBlock,
  PhoneListRowBlock,
  PhoneListSectionHeaderBlock,
} from '@/components/lego_blocks/units/PhoneListBlock'
import { ProjectColorNameBlock } from '@/components/lego_blocks/units/ui/ProjectColorMarkBlock'
import { StateLineBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { cn } from '@/lib/utils'
import { FOCUS_RING_CLASS_BLOCK, SELECTED_ROW_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/selectedStyleBlock'

// The sidebar of a workspace tab: the tab's views first, then the things it
// is about, in groups that fold. It answers "where am I and where can I go"
// for the whole tab, so the page itself never needs its own navigation.
//
// First built as F9's sidebar (views, then every business in three groups);
// this is that sidebar with nothing about businesses in it. F9's own sidebar
// is now this one with its data passed in.
//
// On an iPhone the same content is the tab's list page (large title, grouped
// rows); picking a row pushes to the page.

export interface WorkspaceNavItemBlock {
  id: string
  label: string
  /** The label as it is drawn, when plain words are not enough: a project's name in its colour. The row that is picked keeps its plain words, which are read on its ground. */
  drawnLabel?: ReactNode
  /** The project it belongs to, by key or name: its icon and name are drawn in that colour, but not while it is picked. */
  project?: string
  /** A view's icon (lucide). A thing usually has `leading` instead. */
  icon?: ComponentType<{ className?: string }>
  /** A small mark before the label: a logo, an avatar, an initial. Sized by the caller for the sidebar (16px). */
  leading?: ReactNode
  /** The same mark at the phone list's size (22px), when it differs. */
  phoneLeading?: ReactNode
  /** Small quiet text at the row's end (a count, a share), or a mark. */
  trailing?: ReactNode
  /** The same for the phone list, when it differs. */
  phoneTrailing?: ReactNode
  /** A second, quiet line under the label: when a schedule runs, whose a thing is. Something drawn, such as a bar with its figures, takes the room it needs. */
  detail?: ReactNode
  /** On a quiet ground of its own: something under way now, over the list. */
  isCard?: boolean
  /** A name that is read, not recognised (a question, an idea), goes on over a second line. */
  isLong?: boolean
  /** Hover text. */
  title?: string
  active: boolean
  onSelect: () => void
  /** The row can be dragged onto another one (mouse only: offer the same in a menu). */
  draggable?: boolean
  /** What dropping the row with this id here does; null when it cannot go here. */
  takes?: (draggedId: string) => (() => void) | null
}

export interface WorkspaceNavGroupBlock {
  id: string
  label: string
  /** The group's name as it is drawn, when plain words are not enough: a project's in its colour. */
  drawnLabel?: ReactNode
  /** Hover text saying what puts a thing in this group. */
  hint?: string
  /** At the group's end: "16/30". */
  count?: string
  /** What `count` means, on hover: "16 of 30 studied". */
  countTitle?: string
  /** After the group's name in the phone list's heading: "16/30 studied". */
  phoneCount?: string
  /**
   * False for a group that never folds: every item is always one click away.
   * Use it when the groups are few and each holds a handful of views (a project
   * and its pages), not a long list of things.
   */
  folds?: boolean
  /**
   * Makes the group's name a link to the group itself (a project's own page),
   * drawn in the accent colour while it or one of its items is on screen.
   * In a group that folds, the arrow beside the name does the folding.
   * On the iPhone's list the heading over the group opens it.
   */
  heading?: { current: boolean; onSelect: () => void }
  /** Unfolded until the person folds it. Without it a group starts folded. */
  startsOpen?: boolean
  /** At the group's end while it is folded: a mark for what cannot be seen then. */
  foldedTrailing?: ReactNode
  items: WorkspaceNavItemBlock[]
}

export interface WorkspaceNavSectionBlock {
  id: string
  /** A small grey heading. The first section's is usually the tab's name. */
  label?: string
  /**
   * The same heading on the iPhone's list page, over the section's `items`.
   * It is the `label` unless that only repeats the large title; `''` leaves it out.
   */
  phoneLabel?: string
  /** At the heading's end: "23/48 studied". */
  trailing?: string
  trailingHint?: string
  /** Rows shown straight under the heading: the tab's views. */
  items?: WorkspaceNavItemBlock[]
  /** One quiet line shown when the section holds nothing: "No projects yet". Without it an empty section is left out, heading and all. */
  empty?: string
  /** While its things are still being read, what is being done: "Reading your projects". Shown under what it has. */
  waiting?: string
  /** Folding groups of things. A folded group still shows the selected thing. */
  groups?: WorkspaceNavGroupBlock[]
}

const ROW_IDLE = 'text-foreground/80 hover:bg-border/70'

/** How long a dragged row rests on a folded group before it unfolds. */
const UNFOLD_AFTER_MS = 500

/** The row being dragged, and the one it is over. */
interface Dragging {
  id: string | null
  over: string | null
  set: (next: { id: string | null; over: string | null }) => void
}

/** The groups the person has turned from how they start: opened, or folded when they start open. */
function readTurnedGroups(storageKey: string | undefined): Set<string> {
  if (!storageKey) return new Set()
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(storageKey) ?? '[]')
    return new Set(Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === 'string') : [])
  } catch {
    return new Set()
  }
}

/** A drag crossing a row's own words leaves them, not the row. */
const hasLeft = (event: DragEvent<HTMLElement>) => !(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)

/** The handlers of a row that can be dragged, or dropped on. */
function dragProps(item: WorkspaceNavItemBlock, { id, over, set }: Dragging) {
  const drop = id !== null && id !== item.id ? item.takes?.(id) ?? null : null
  return {
    draggable: item.draggable || undefined,
    onDragStart: item.draggable ? (event: DragEvent) => {
      event.dataTransfer.effectAllowed = 'move'
      event.dataTransfer.setData('text/plain', item.label)
      set({ id: item.id, over: null })
    } : undefined,
    onDragEnd: item.draggable ? () => set({ id: null, over: null }) : undefined,
    onDragOver: drop ? (event: DragEvent) => {
      event.preventDefault()
      if (over !== item.id) set({ id, over: item.id })
    } : undefined,
    onDragLeave: drop ? (event: DragEvent<HTMLElement>) => { if (hasLeft(event)) set({ id, over: null }) } : undefined,
    onDrop: drop ? (event: DragEvent) => {
      event.preventDefault()
      set({ id: null, over: null })
      drop()
    } : undefined,
  }
}

const isEmptySection = (section: WorkspaceNavSectionBlock) => !section.items?.length && !section.groups?.some(group => group.items.length > 0)

/** A row's icon or name, in the colour of the project it belongs to. */
const tinted = (item: WorkspaceNavItemBlock, drawn: ReactNode) => (item.project ? <ProjectColorNameBlock project={item.project}>{drawn}</ProjectColorNameBlock> : drawn)

/** One row, as a section shows it (`view`) or inside a group, where it is indented. */
function NavRowBlock({ item, place, dragging }: { item: WorkspaceNavItemBlock; place: 'view' | 'group'; dragging: Dragging }) {
  const Icon = item.icon
  return (
    <button
      type="button"
      onClick={item.onSelect}
      title={item.title}
      aria-current={item.active ? 'page' : undefined}
      {...dragProps(item, dragging)}
      className={cn(
        'ltm-motion-fast flex w-full items-center rounded-control text-left text-body transition-colors [@media(pointer:coarse)]:min-h-11',
        // In a group, a thing (a mark before its name) sits tighter than a view (an icon before its name).
        place === 'view' ? 'h-8 gap-2.5 px-2.5' : Icon ? 'h-8 gap-2.5 pl-4 pr-2' : 'h-7 gap-2 pl-6 pr-2',
        (item.detail || item.isLong) && 'h-auto py-1.5',
        item.isCard && 'py-2.5',
        item.isCard && !item.active && 'bg-foreground/[0.05]',
        FOCUS_RING_CLASS_BLOCK,
        item.active ? SELECTED_ROW_CLASS_BLOCK : ROW_IDLE,
        dragging.id === item.id && 'opacity-40',
        dragging.over === item.id && 'ring-2 ring-inset ring-info-vivid',
      )}
    >
      {Icon ? (item.active ? <Icon className="h-4 w-4 shrink-0 text-foreground" /> : tinted(item, <Icon className={cn('h-4 w-4 shrink-0', !item.project && 'text-muted-foreground')} />)) : item.leading}
      <span className={cn('min-w-0 flex-1', !item.isLong && 'truncate')}>
        {item.isLong ? <span className="line-clamp-2 leading-snug">{item.active ? item.label : tinted(item, item.label)}</span> : item.active ? item.label : tinted(item, item.drawnLabel ?? item.label)}
        {item.detail && <span className={cn('block text-caption', typeof item.detail === 'string' ? 'truncate' : 'whitespace-normal', item.active ? 'font-normal text-foreground/75' : 'text-muted-foreground')}>{item.detail}</span>}
      </span>
      {item.trailing !== undefined && (
        <span className={cn(
          'text-caption tabular-nums',
          place === 'group' && 'flex items-center gap-2',
          item.active ? 'font-normal text-foreground/75' : 'text-muted-foreground',
        )}>{item.trailing}</span>
      )}
    </button>
  )
}

/** The name of a group that folds. Where the name opens a page of its own, only the arrow folds. */
function FoldingHeadingBlock({ group, open, isDragging, onToggle }: {
  group: WorkspaceNavGroupBlock
  open: boolean
  isDragging: boolean
  onToggle: () => void
}) {
  const unfolding = useRef<number | null>(null)
  const stopUnfolding = () => {
    if (unfolding.current !== null) window.clearTimeout(unfolding.current)
    unfolding.current = null
  }
  useEffect(() => stopUnfolding, [])
  const arrow = <ChevronRight className={cn('h-3.5 w-3.5 shrink-0 text-muted-foreground/70 transition-transform duration-150', open && 'rotate-90')} />
  const name = (
    <>
      <span className="truncate">{group.drawnLabel ?? group.label}</span>
      {!open && group.foldedTrailing && <span className="ml-auto flex shrink-0 items-center gap-1 pr-0.5">{group.foldedTrailing}</span>}
      {group.count && (
        <span className={cn('text-caption font-normal tabular-nums text-muted-foreground', (open || !group.foldedTrailing) && 'ml-auto')} title={group.countTitle}>{group.count}</span>
      )}
    </>
  )
  const row = 'ltm-motion-fast flex h-7 [@media(pointer:coarse)]:min-h-11 w-full items-center rounded-control text-left text-body font-medium text-foreground/80 transition-colors hover:bg-border/70'
  // A dragged row resting on a folded group unfolds it, so it can go inside.
  const unfolds = {
    onDragOver: isDragging && !open ? () => { unfolding.current ??= window.setTimeout(() => { unfolding.current = null; onToggle() }, UNFOLD_AFTER_MS) } : undefined,
    onDragLeave: (event: DragEvent<HTMLElement>) => { if (hasLeft(event)) stopUnfolding() },
    onDrop: stopUnfolding,
  }
  if (!group.heading) {
    return (
      <button type="button" onClick={onToggle} aria-expanded={open} title={group.hint} className={cn(row, 'gap-1.5 px-1.5')} {...unfolds}>
        {arrow}{name}
      </button>
    )
  }
  return (
    <div className={cn(row, group.heading.current && 'font-semibold text-tone-orange')} {...unfolds}>
      <button type="button" onClick={onToggle} aria-expanded={open} aria-label={`${open ? 'Fold' : 'Unfold'} ${group.label}`} className="flex h-full shrink-0 items-center pl-1.5 pr-1">{arrow}</button>
      <button type="button" onClick={group.heading.onSelect} aria-current={group.heading.current ? 'true' : undefined} title={group.hint} className="flex h-full min-w-0 flex-1 items-center gap-1.5 pr-1.5 text-left">{name}</button>
    </div>
  )
}

/** The same row on the iPhone's list page. */
function PhoneNavRowBlock({ item }: { item: WorkspaceNavItemBlock }) {
  const Icon = item.icon
  return (
    <PhoneListRowBlock
      icon={item.phoneLeading ?? (Icon ? tinted(item, <Icon className={cn(PHONE_LIST_ICON_CLASS_BLOCK, item.project && 'text-inherit')} />) : item.leading)}
      label={item.detail
        ? <>{tinted(item, item.drawnLabel ?? item.label)}<span className={cn('block text-body text-muted-foreground', typeof item.detail === 'string' ? 'truncate' : 'whitespace-normal')}>{item.detail}</span></>
        : tinted(item, item.drawnLabel ?? item.label)}
      trailing={item.phoneTrailing ?? item.trailing}
      onClick={item.onSelect}
    />
  )
}

/** Nothing to list and no words for it: a heading alone would only puzzle. The first section's names the tab. */
const hasNothing = (section: WorkspaceNavSectionBlock) => !section.items?.length && !section.empty && !section.waiting && !section.groups?.some(group => group.items.length > 0)

export function WorkspaceSidebarBlock({
  title,
  sections,
  phoneListMode = false,
  openGroupsStorageKey,
  foldGroupsEvent,
  ariaLabel,
  header,
}: {
  /** The tab's name: the phone list's large title. */
  title: string
  sections: WorkspaceNavSectionBlock[]
  phoneListMode?: boolean
  /** Where the open groups are remembered on this device. Without it, groups start folded each visit. */
  openGroupsStorageKey?: string
  /** A window event that folds every group, for a view that needs the room. */
  foldGroupsEvent?: string
  ariaLabel?: string
  /** Above the sections: a search field, a card. On the phone it comes under the large title. */
  header?: ReactNode
}) {
  const [turnedGroups, setTurnedGroups] = useState<Set<string>>(() => readTurnedGroups(openGroupsStorageKey))
  const [drag, setDrag] = useState<{ id: string | null; over: string | null }>({ id: null, over: null })
  const dragging: Dragging = { ...drag, set: setDrag }
  const isOpen = (group: WorkspaceNavGroupBlock) => turnedGroups.has(group.id) !== Boolean(group.startsOpen)
  // What "fold everything" leaves: the groups that start open, turned.
  const allFolded = useRef<string[]>([])
  allFolded.current = sections.flatMap(section => section.groups ?? []).filter(group => group.startsOpen).map(group => group.id)
  const remember = (next: Set<string>) => {
    if (!openGroupsStorageKey) return
    try { window.localStorage.setItem(openGroupsStorageKey, JSON.stringify([...next])) } catch { /* per-viewer nicety only */ }
  }
  const toggleGroup = (id: string) => setTurnedGroups((previous) => {
    const next = new Set(previous)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    remember(next)
    return next
  })
  useEffect(() => {
    if (!foldGroupsEvent) return
    const fold = () => setTurnedGroups((previous) => {
      const next = new Set(allFolded.current)
      if (previous.size === next.size && [...next].every(id => previous.has(id))) return previous
      remember(next)
      return next
    })
    window.addEventListener(foldGroupsEvent, fold)
    return () => window.removeEventListener(foldGroupsEvent, fold)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `remember` only reads the storage key
  }, [foldGroupsEvent, openGroupsStorageKey])

  // A heading over nothing reads as broken: an empty section says so in words, or is not there.
  const shownSections = sections.filter(section => !isEmptySection(section) || section.empty || section.waiting)

  if (phoneListMode) {
    return (
      <>
        <PhoneLargeTitleBlock title={title} />
        {header}
        {shownSections.map((section, sectionIndex) => {
          const heading = section.phoneLabel ?? (section.label === title ? '' : section.label)
          return (
          <div key={section.id}>
            {section.items && heading && (section.items.length > 0 || section.empty || section.waiting) && (
              <PhoneListSectionHeaderBlock className={sectionIndex === 0 ? 'pt-1' : undefined}>{heading}</PhoneListSectionHeaderBlock>
            )}
            {section.items && section.items.length > 0 && (
              <PhoneListGroupBlock>
                {section.items.map(item => <PhoneNavRowBlock key={item.id} item={item} />)}
              </PhoneListGroupBlock>
            )}
            {section.waiting ? <StateLineBlock kind="waiting" className="px-4 py-3 text-title">{section.waiting}</StateLineBlock> : isEmptySection(section) && (
              <p className="px-4 py-3 text-title text-muted-foreground">{section.empty}</p>
            )}
            {(section.groups ?? []).filter(group => group.items.length > 0).map(group => (
              <div key={group.id}>
                <PhoneListSectionHeaderBlock onOpen={group.heading?.onSelect}>{group.phoneCount ? `${group.label} · ${group.phoneCount}` : group.label}</PhoneListSectionHeaderBlock>
                <PhoneListGroupBlock enabled>
                  {group.items.map(item => <PhoneNavRowBlock key={item.id} item={item} />)}
                </PhoneListGroupBlock>
              </div>
            ))}
          </div>
          )
        })}
      </>
    )
  }

  return (
    <>
      {header}
      {shownSections.map((section, sectionIndex) => (
        <div key={section.id} className={cn(sectionIndex > 0 && 'mt-5')}>
          {(section.label || section.trailing) && !hasNothing(section) && (
            <div className={cn('flex items-baseline justify-between px-2.5', sectionIndex === 0 ? 'mb-1.5' : 'mb-1')}>
              <p className="text-caption font-semibold text-muted-foreground">{section.label}</p>
              {section.trailing && <p className="text-caption tabular-nums text-muted-foreground" title={section.trailingHint}>{section.trailing}</p>}
            </div>
          )}
          {section.items && section.items.length > 0 && (
            <nav className="space-y-0.5" aria-label={sectionIndex === 0 ? ariaLabel ?? `${title} views` : section.label}>
              {section.items.map(item => <NavRowBlock key={item.id} item={item} place="view" dragging={dragging} />)}
            </nav>
          )}
          {section.waiting ? <StateLineBlock kind="waiting" className="px-2.5 py-1">{section.waiting}</StateLineBlock> : isEmptySection(section) && (
            <p className="px-2.5 py-1 text-label text-muted-foreground">{section.empty}</p>
          )}
          {section.groups && (
            <div className="space-y-0.5">
              {section.groups.filter(group => group.items.length > 0).map((group) => {
                const folds = group.folds !== false
                const open = !folds || isOpen(group)
                // Folded, a group still shows the thing you're on, so the sidebar says where you are.
                const visible = open ? group.items : group.items.filter(item => item.active)
                return (
                  <div key={group.id} className={cn(!folds && 'mb-2')}>
                    {!folds ? (
                      <button
                        type="button"
                        onClick={group.heading?.onSelect}
                        disabled={!group.heading}
                        aria-current={group.heading?.current ? 'true' : undefined}
                        title={group.hint}
                        className={cn(
                          'ltm-motion-fast flex h-7 [@media(pointer:coarse)]:min-h-11 w-full items-center gap-1.5 rounded-control px-2.5 text-left text-body font-medium text-foreground/80 transition-colors enabled:hover:bg-border/70',
                          group.heading?.current && 'font-semibold text-tone-orange',
                        )}
                      >
                        <span className="truncate">{group.drawnLabel ?? group.label}</span>
                        {group.count && (
                          <span className="ml-auto text-caption font-normal tabular-nums text-muted-foreground" title={group.countTitle}>{group.count}</span>
                        )}
                      </button>
                    ) : <FoldingHeadingBlock group={group} open={open} isDragging={drag.id !== null} onToggle={() => toggleGroup(group.id)} />}
                    {visible.length > 0 && (
                      <div className="mb-1 space-y-px">
                        {visible.map(item => <NavRowBlock key={item.id} item={item} place="group" dragging={dragging} />)}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      ))}
    </>
  )
}
