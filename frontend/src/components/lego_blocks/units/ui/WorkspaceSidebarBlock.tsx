import { useEffect, useState, type ComponentType, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import {
  PHONE_LIST_ICON_CLASS_BLOCK,
  PhoneLargeTitleBlock,
  PhoneListGroupBlock,
  PhoneListRowBlock,
  PhoneListSectionHeaderBlock,
} from '@/components/lego_blocks/units/PhoneListBlock'
import { cn } from '@/lib/utils'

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
  /** A view's icon (lucide). A thing usually has `leading` instead. */
  icon?: ComponentType<{ className?: string }>
  /** A small mark before the label: a logo, an avatar, an initial. Sized by the caller for the sidebar (16px). */
  leading?: ReactNode
  /** The same mark at the phone list's size (22px), when it differs. */
  phoneLeading?: ReactNode
  /** Small quiet text at the row's end (a count, a share), or a mark. Gets `onDark` when the row is the selected, black one. */
  trailing?: ReactNode | ((onDark: boolean) => ReactNode)
  /** The same for the phone list, when it differs. */
  phoneTrailing?: ReactNode
  /** Hover text. */
  title?: string
  active: boolean
  onSelect: () => void
}

export interface WorkspaceNavGroupBlock {
  id: string
  label: string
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
   * Only for a group that does not fold, where the name has no folding to do.
   */
  heading?: { current: boolean; onSelect: () => void }
  items: WorkspaceNavItemBlock[]
}

export interface WorkspaceNavSectionBlock {
  id: string
  /** A small grey heading. The first section's is usually the tab's name. */
  label?: string
  /** At the heading's end: "23/48 studied". */
  trailing?: string
  trailingHint?: string
  /** Rows shown straight under the heading: the tab's views. */
  items?: WorkspaceNavItemBlock[]
  /** Folding groups of things. A folded group still shows the selected thing. */
  groups?: WorkspaceNavGroupBlock[]
}

const ROW_ACTIVE = 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-900'
const ROW_IDLE = 'text-zinc-700 hover:bg-zinc-200/70 dark:text-zinc-200 dark:hover:bg-zinc-800'

function readOpenGroups(storageKey: string | undefined): Set<string> {
  if (!storageKey) return new Set()
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(storageKey) ?? '[]')
    return new Set(Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === 'string') : [])
  } catch {
    return new Set()
  }
}

const trailingOf = (item: WorkspaceNavItemBlock, onDark: boolean): ReactNode =>
  (typeof item.trailing === 'function' ? item.trailing(onDark) : item.trailing)

export function WorkspaceSidebarBlock({
  title,
  sections,
  phoneListMode = false,
  openGroupsStorageKey,
  foldGroupsEvent,
  ariaLabel,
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
}) {
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => readOpenGroups(openGroupsStorageKey))
  const remember = (next: Set<string>) => {
    if (!openGroupsStorageKey) return
    try { window.localStorage.setItem(openGroupsStorageKey, JSON.stringify([...next])) } catch { /* per-viewer nicety only */ }
  }
  const toggleGroup = (id: string) => setOpenGroups((previous) => {
    const next = new Set(previous)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    remember(next)
    return next
  })
  useEffect(() => {
    if (!foldGroupsEvent) return
    const fold = () => setOpenGroups((previous) => {
      if (previous.size === 0) return previous
      const next = new Set<string>()
      remember(next)
      return next
    })
    window.addEventListener(foldGroupsEvent, fold)
    return () => window.removeEventListener(foldGroupsEvent, fold)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `remember` only reads the storage key
  }, [foldGroupsEvent, openGroupsStorageKey])

  if (phoneListMode) {
    return (
      <>
        <PhoneLargeTitleBlock title={title} />
        {sections.map(section => (
          <div key={section.id}>
            {section.items && section.items.length > 0 && (
              <PhoneListGroupBlock enabled>
                {section.items.map((item) => {
                  const Icon = item.icon
                  return (
                    <PhoneListRowBlock
                      key={item.id}
                      icon={Icon ? <Icon className={PHONE_LIST_ICON_CLASS_BLOCK} /> : item.phoneLeading ?? item.leading}
                      label={item.label}
                      trailing={item.phoneTrailing ?? trailingOf(item, false)}
                      onClick={item.onSelect}
                    />
                  )
                })}
              </PhoneListGroupBlock>
            )}
            {(section.groups ?? []).filter(group => group.items.length > 0).map(group => (
              <div key={group.id}>
                <PhoneListSectionHeaderBlock>{group.phoneCount ? `${group.label} · ${group.phoneCount}` : group.label}</PhoneListSectionHeaderBlock>
                <PhoneListGroupBlock enabled>
                  {group.items.map(item => (
                    <PhoneListRowBlock
                      key={item.id}
                      icon={item.icon ? <item.icon className={PHONE_LIST_ICON_CLASS_BLOCK} /> : item.phoneLeading ?? item.leading}
                      label={item.label}
                      trailing={item.phoneTrailing ?? trailingOf(item, false)}
                      onClick={item.onSelect}
                    />
                  ))}
                </PhoneListGroupBlock>
              </div>
            ))}
          </div>
        ))}
      </>
    )
  }

  return (
    <>
      {sections.map((section, sectionIndex) => (
        <div key={section.id} className={cn(sectionIndex > 0 && 'mt-5')}>
          {(section.label || section.trailing) && (
            <div className={cn('flex items-baseline justify-between px-2.5', sectionIndex === 0 ? 'mb-1.5' : 'mb-1')}>
              <p className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">{section.label}</p>
              {section.trailing && <p className="text-[11px] tabular-nums text-zinc-400" title={section.trailingHint}>{section.trailing}</p>}
            </div>
          )}
          {section.items && section.items.length > 0 && (
            <nav className="space-y-0.5" aria-label={sectionIndex === 0 ? ariaLabel ?? `${title} views` : section.label}>
              {section.items.map((item) => {
                const Icon = item.icon
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={item.onSelect}
                    title={item.title}
                    aria-current={item.active ? 'page' : undefined}
                    className={cn(
                      'ltm-motion-fast flex h-8 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-[13px] transition-colors',
                      // A ring for the keyboard only; a click shouldn't leave an outline on the black row.
                      'outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40',
                      item.active ? ROW_ACTIVE : ROW_IDLE,
                    )}
                  >
                    {Icon ? <Icon className={cn('h-4 w-4 shrink-0', item.active ? 'text-white dark:text-zinc-900' : 'text-zinc-500 dark:text-zinc-400')} /> : item.leading}
                    <span className="min-w-0 flex-1 truncate">{item.label}</span>
                    {item.trailing !== undefined && (
                      <span className={cn('text-[11px] tabular-nums', item.active ? 'text-white/80 dark:text-zinc-900/70' : 'text-zinc-400')}>{trailingOf(item, item.active)}</span>
                    )}
                  </button>
                )
              })}
            </nav>
          )}
          {section.groups && (
            <div className="space-y-0.5">
              {section.groups.filter(group => group.items.length > 0).map((group) => {
                const folds = group.folds !== false
                const open = !folds || openGroups.has(group.id)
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
                          'ltm-motion-fast flex h-7 w-full items-center gap-1.5 rounded-md px-2.5 text-left text-[13px] font-medium text-zinc-700 transition-colors enabled:hover:bg-zinc-200/70 dark:text-zinc-200 dark:enabled:hover:bg-zinc-800',
                          group.heading?.current && 'text-orange-600 dark:text-orange-400',
                        )}
                      >
                        <span className="truncate">{group.label}</span>
                        {group.count && (
                          <span className="ml-auto text-[11px] font-normal tabular-nums text-zinc-400" title={group.countTitle}>{group.count}</span>
                        )}
                      </button>
                    ) : (
                    <button
                      type="button"
                      onClick={() => toggleGroup(group.id)}
                      aria-expanded={open}
                      title={group.hint}
                      className="ltm-motion-fast flex h-7 w-full items-center gap-1.5 rounded-md px-1.5 text-left text-[13px] font-medium text-zinc-700 transition-colors hover:bg-zinc-200/70 dark:text-zinc-200 dark:hover:bg-zinc-800"
                    >
                      <ChevronRight className={cn('h-3.5 w-3.5 shrink-0 text-zinc-400 transition-transform duration-150', open && 'rotate-90')} />
                      <span className="truncate">{group.label}</span>
                      {group.count && (
                        <span className="ml-auto text-[11px] font-normal tabular-nums text-zinc-400" title={group.countTitle}>{group.count}</span>
                      )}
                    </button>
                    )}
                    {visible.length > 0 && (
                      <div className="mb-1 space-y-px">
                        {visible.map(item => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={item.onSelect}
                            title={item.title}
                            aria-current={item.active ? 'page' : undefined}
                            className={cn(
                              'ltm-motion-fast flex w-full items-center rounded-md pr-2 text-left text-[13px] transition-colors',
                              // A thing (a mark before its name) sits tighter than a view (an icon before its name).
                              item.icon ? 'h-8 gap-2.5 pl-4' : 'h-7 gap-2 pl-6',
                              'outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40',
                              item.active ? ROW_ACTIVE : ROW_IDLE,
                            )}
                          >
                            {item.icon ? <item.icon className={cn('h-4 w-4 shrink-0', item.active ? 'text-white dark:text-zinc-900' : 'text-zinc-500 dark:text-zinc-400')} /> : item.leading}
                            <span className="min-w-0 flex-1 truncate">{item.label}</span>
                            {item.trailing !== undefined && (
                              <span className={cn('flex items-center gap-2 text-[11px] tabular-nums', item.active ? 'text-white/80 dark:text-zinc-900/70' : 'text-zinc-400')}>{trailingOf(item, item.active)}</span>
                            )}
                          </button>
                        ))}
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
