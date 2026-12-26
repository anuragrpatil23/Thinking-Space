import { useEffect, useMemo, type ReactNode } from 'react'
import { useWorkspaceShellBlock } from '@/components/lego_blocks/hooks/useWorkspaceShellBlock'
import { usePersonalTabNameBlock } from '@/components/lego_blocks/hooks/usePersonalTabNameBlock'
import { WorkspaceShellBlock } from '@/components/lego_blocks/integrations/WorkspaceShellBlock'
import { personalTabRouteBlock } from '@/components/lego_blocks/units/personalTabManifestBlock'
import { TabNoticeHostBlock } from '@/components/lego_blocks/units/ui/TabPageBlock'
import { WorkspaceSidebarBlock, type WorkspaceNavSectionBlock } from '@/components/lego_blocks/units/ui/WorkspaceSidebarBlock'
import { workspaceTabSidebarChromeBlock } from '@/services/lego_blocks/units/workspaceTabSidebarChromeBlock'

/**
 * Whether the tab's list is one row. While a tab still reads its files its list is often one row too: that it has
 * had more is remembered on this device, so that such a tab does not open on its page first.
 */
function useIsOneRow(tab: string, sections: WorkspaceNavSectionBlock[]): boolean {
  const key = `personal-tab:${tab}:has-list`
  const rows = sections.reduce((sum, { items = [], groups = [], waiting }) => sum + items.length + (waiting ? 1 : 0) + groups.reduce((inside, group) => inside + group.items.length, 0), 0)
  useEffect(() => {
    try { if (rows > 1) localStorage.setItem(key, '1') } catch { /* it is only worked out again */ }
  }, [key, rows])
  return useMemo(() => {
    if (rows !== 1) return false
    try { return localStorage.getItem(key) !== '1' } catch { return true }
  }, [key, rows])
}

/**
 * A personal tab's whole frame: the same one F9 is drawn in. A sidebar with
 * the tab's views and the things it is about, and the page beside it on the
 * grey workspace ground.
 *
 *   <TabWorkspaceBlock tab="reading-list" title="Reading list" sections={[
 *     { id: 'views', label: 'Reading list', items: [ …the views… ] },
 *     { id: 'books', label: 'Books', trailing: '3/12 read', groups: [ …books by status… ] },
 *   ]}>
 *     {the page for whatever is selected: a TabPageBlock}
 *   </TabWorkspaceBlock>
 *
 * The tab keeps "what is selected" itself (useTabPlaceBlock, so Back steps through it) and marks the
 * matching sidebar item `active`. Folding the sidebar, the top bar's button,
 * the iPad's swipe and the iPhone's list-then-page flow all come with it.
 *
 * A tab with a single page and no list of things passes no `sections`: there
 * is then no sidebar at all, just the page on the same ground. A list of one row
 * is none on the iPhone either: the tab opens on its page there.
 */
export function TabWorkspaceBlock({
  tab,
  title: ownTitle,
  sections = [],
  sidebarFooter,
  isFooterOnPhone,
  isSidebarWide,
  inspector,
  children,
}: {
  /** The tab's id (its folder's name). */
  tab: string
  /** The tab's name: the iPhone list's large title, and what the top bar calls it. A name the person gave the tab in Settings is shown instead. */
  title: string
  sections?: WorkspaceNavSectionBlock[]
  /** Pinned under the sidebar: how fresh the data is, a refresh. */
  sidebarFooter?: ReactNode
  /** The iPhone's list ends with it too: it says something the person must see or do there (words that were not sent). */
  isFooterOnPhone?: boolean
  /** Wider, for a sidebar whose rows are read: questions, ideas. */
  isSidebarWide?: boolean
  /** A column at the right for what is selected on the page (an InspectorPanelBlock), as on a canvas board. Null when nothing is. */
  inspector?: ReactNode
  children: ReactNode
}) {
  const title = usePersonalTabNameBlock(tab, ownTitle)
  const hasSidebar = sections.length > 0
  const isOneRow = useIsOneRow(tab, sections)
  const shell = useWorkspaceShellBlock({
    route: personalTabRouteBlock(tab),
    chrome: workspaceTabSidebarChromeBlock,
    label: title,
    collapsedStorageKey: `personal-tab:${tab}:sidebar-collapsed`,
    hasSidebar,
    phoneSkipsList: isOneRow,
  })
  const { select } = shell
  // Every selection goes through the shell, so on the iPhone it also moves from the list to the page.
  const wired = useMemo<WorkspaceNavSectionBlock[]>(() => sections.map(section => ({
    ...section,
    items: section.items?.map(item => ({ ...item, onSelect: () => select(item.onSelect) })),
    groups: section.groups?.map(group => ({
      ...group,
      heading: group.heading && { ...group.heading, onSelect: () => select(group.heading!.onSelect) },
      items: group.items.map(item => ({ ...item, onSelect: () => select(item.onSelect) })),
    })),
  })), [sections, select])

  return (
    <>
      <WorkspaceShellBlock
        tab={tab}
        shell={shell}
        sidebar={hasSidebar && (
          <WorkspaceSidebarBlock
            title={title}
            sections={wired}
            phoneListMode={shell.phoneListMode}
            openGroupsStorageKey={`personal-tab:${tab}:open-groups`}
          />
        )}
        sidebarFooter={sidebarFooter}
        isFooterOnPhone={isFooterOnPhone}
        isSidebarWide={isSidebarWide}
        inspector={inspector}
      >
        {children}
      </WorkspaceShellBlock>
      <TabNoticeHostBlock />
    </>
  )
}
