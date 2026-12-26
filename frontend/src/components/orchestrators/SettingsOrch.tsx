import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useSelectionColorBlock } from '@/components/lego_blocks/hooks/shared/useSelectionColorBlock'
import { useNamedPersonalTabsBlock } from '@/components/lego_blocks/hooks/shared/usePersonalTabNamesBlock'
import { isSettingsTabHiddenBlock } from '@/services/lego_blocks/units/hiddenSurfacesBlock'
import { EXAMPLE_TABS_BLOCK, PERSONAL_TABS_BLOCK } from '@/components/lego_blocks/units/personalTabsBlock'
import { PersonalTabSettingsBlock } from '@/components/lego_blocks/integrations/PersonalTabSettingsBlock'
import { SettingsExampleTabsSectionBlock } from '@/components/lego_blocks/integrations/SettingsExampleTabsSectionBlock'
import { cn } from '@/lib/utils'
import { isElectron } from '@/services/lego_blocks/integrations/fsBlock'
import { thisDeviceLabelBlock } from '@/services/lego_blocks/units/thisDeviceLabelBlock'
import { settingsSidebarChromeBlock } from '@/services/lego_blocks/units/settingsSidebarChromeBlock'
import { useWorkspaceShellBlock, type WorkspaceShellStateBlock } from '@/components/lego_blocks/hooks/useWorkspaceShellBlock'
import { PageBarBlock } from '@/components/lego_blocks/units/ui/PageBarBlock'
import { SettingsSectionHeaderBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { TabNoticeHostBlock } from '@/components/lego_blocks/units/ui/TabPageBlock'
import { WorkspaceShellBlock } from '@/components/lego_blocks/integrations/WorkspaceShellBlock'
import { WorkspaceSidebarBlock } from '@/components/lego_blocks/units/ui/WorkspaceSidebarBlock'
import { WorkspaceProfilesSettingsBlock } from '@/components/lego_blocks/integrations/WorkspaceProfilesSettingsBlock'
import { NavRailSettingsBlock } from '@/components/lego_blocks/integrations/NavRailSettingsBlock'
import SettingsAiSectionBlock from '@/components/lego_blocks/integrations/SettingsAiSectionBlock'
import SettingsAccountsSectionBlock from '@/components/lego_blocks/integrations/SettingsAccountsSectionBlock'
import { useUIThemeBlock } from '@/components/lego_blocks/units/UIThemeBlock'
import { readMarkdownEditorSettingsBlock } from '@/services/lego_blocks/integrations/markdownEditorSettingsBlock'
import {
  type SchedulerSettingsBlock,
} from '@/services/orchestrators/schedulerSettingsOrch'
import { type ExplorerFolderColorPreferenceBlock, type ExplorerIconStyleBlock } from '@/services/orchestrators/vaultUiPreferencesOrch'
import ProjectsSettingsBlock from '@/components/lego_blocks/integrations/ProjectsSettingsBlock'
import { SettingsRssSectionBlock } from '@/components/lego_blocks/integrations/SettingsRssSectionBlock'
import { SettingsAboutSectionBlock } from '@/components/lego_blocks/integrations/SettingsAboutSectionBlock'
import type { ComponentType } from 'react'
import { SettingsFindResultsBlock, SettingsListHeaderBlock } from '@/components/lego_blocks/integrations/SettingsFindBlock'
import { SETTINGS_CHANGED_OUTSIDE_EVENT_BLOCK } from '@/services/lego_blocks/units/settingsQueueApiBlock'
import { SettingsTileBlock } from '@/components/lego_blocks/units/SettingsTileBlock'
import { UI_COLOR_MODE_OPTIONS_BLOCK } from '@/components/lego_blocks/units/UIThemeBlock'
import { HOME_PAGE_CHOICES_BLOCK } from '@/services/lego_blocks/integrations/homePageSettingBlock'
import { useHomePageChoiceBlock } from '@/components/lego_blocks/hooks/shared/useHomePageChoiceBlock'
import {
  DEFAULT_SETTINGS_PAGE_BLOCK,
  EXAMPLE_TABS_PAGE_BLOCK,
  SETTINGS_PAGE_GROUPS_BLOCK,
  findSettingsPageBlock,
  lightSettingsRowBlock,
  searchSettingsBlock,
  tabAccountsSearchEntryBlock,
  type SettingsPageGroupBlock,
  type SettingsPageRefBlock,
  type SettingsSearchEntryBlock,
  type SettingsToneBlock,
} from '@/components/lego_blocks/units/settingsPagesBlock'
import AiActivityProjectMappingSettingsBlock from '@/components/lego_blocks/integrations/AiActivityProjectMappingSettingsBlock'
import SettingsAppearanceSectionBlock from '@/components/lego_blocks/integrations/SettingsAppearanceSectionBlock'
import SettingsWritingSectionBlock from '@/components/lego_blocks/integrations/SettingsWritingSectionBlock'
import SettingsHomeSectionBlock from '@/components/lego_blocks/integrations/SettingsHomeSectionBlock'
import SettingsExplorerSectionBlock from '@/components/lego_blocks/integrations/SettingsExplorerSectionBlock'
import SettingsAiActivitySectionBlock from '@/components/lego_blocks/integrations/SettingsAiActivitySectionBlock'
import SettingsProfileSectionBlock from '@/components/lego_blocks/integrations/SettingsProfileSectionBlock'
import { useAppReportsBlock } from '@/services/lego_blocks/units/appReportsBlock'
import ThisMacSettingsBlock from '@/components/lego_blocks/integrations/ThisMacSettingsBlock'
import SettingsAdvancedSectionBlock from '@/components/lego_blocks/integrations/SettingsAdvancedSectionBlock'
import SettingsVaultSectionBlock from '@/components/lego_blocks/integrations/SettingsVaultSectionBlock'

// Which page's work is busy (a save in flight). Not page ids: the keys predate the
// 2026-12-22 regrouping and are only compared with each other.
interface SettingsOrchProps {
  explorerIconStyle: ExplorerIconStyleBlock
  onExplorerIconStyleChange: (nextStyle: ExplorerIconStyleBlock) => void
  explorerFolderColorRules: ExplorerFolderColorPreferenceBlock[]
  onExplorerFolderColorRulesChange: (nextRules: ExplorerFolderColorPreferenceBlock[]) => Promise<void> | void
  explorerSelectedColor: string
  onExplorerSelectedColorChange: (nextColor: string) => void
  schedulerSettings: SchedulerSettingsBlock
  onSchedulerSettingsChange: (nextSettings: SchedulerSettingsBlock) => Promise<void> | void
  onRequestVaultSwitch: () => void
  initialTab?: SettingsPageRefBlock
  /** The link named a page (`?tab=`): on the iPhone it opens that page instead of the list. */
  openInitialTab?: boolean
}

interface SidebarGroup { heading: string; items: Array<{ id: SettingsPageRefBlock; label: string; icon?: ComponentType<{ className?: string }>; tone?: SettingsToneBlock }> }

// The look, the work and AI, then every tab of one's own (each personal tab: its folders, and its
// own page when its tab.tsx gives `settings`), then this device.
const TAB_GROUPS: SidebarGroup[] = [
  ...SETTINGS_PAGE_GROUPS_BLOCK.slice(0, -1).map(toSidebarGroup),
  {
    heading: 'Your tabs',
    items: [
      ...PERSONAL_TABS_BLOCK.map(tab => ({ id: `tab:${tab.id}` as const, label: tab.label, icon: tab.icon, tone: 'teal' as const })),
      ...(EXAMPLE_TABS_BLOCK.length ? [EXAMPLE_TABS_PAGE_BLOCK] : []),
    ],
  },
  toSidebarGroup(SETTINGS_PAGE_GROUPS_BLOCK[SETTINGS_PAGE_GROUPS_BLOCK.length - 1]),
]

function toSidebarGroup(group: SettingsPageGroupBlock): SidebarGroup {
  // "This Mac", "This iPhone": the last group is about the device in your hands.
  return { heading: group.heading === 'This device' ? thisDeviceLabelBlock() : group.heading, items: group.pages.map(page => ({ id: page.id, label: page.label, icon: page.icon, tone: page.tone })) }
}

// The static web build leaves out pages for features it cannot run (see
// staticWebBuildBlock); a heading with nothing left goes too.
const VISIBLE_TAB_GROUPS = TAB_GROUPS
  .map(group => ({ ...group, items: group.items.filter(item => !isSettingsTabHiddenBlock(item.id) && ((item.id !== 'space_profiles' && item.id !== 'this_mac') || isElectron())) }))
  .filter(group => group.items.length > 0)

/** The pages that need nothing from here. */
const PLAIN_PAGES: Partial<Record<SettingsPageRefBlock, ComponentType>> = {
  example_tabs: SettingsExampleTabsSectionBlock,
  space_profiles: WorkspaceProfilesSettingsBlock,
  navigation: NavRailSettingsBlock,
  this_mac: ThisMacSettingsBlock,
  about: SettingsAboutSectionBlock,
}

/** Each personal tab's page is found by its name and what it is for. */
const TAB_SEARCH_ENTRIES: SettingsSearchEntryBlock[] = [
  ...PERSONAL_TABS_BLOCK.flatMap(tab => [
    { page: `tab:${tab.id}` as const, label: tab.label, words: `${tab.description ?? ''} name icon rename folders fetch sync background closed` },
    ...(tab.settingsRows ?? []).map(row => ({ page: `tab:${tab.id}` as const, ...row })),
  ]),
  ...tabAccountsSearchEntryBlock(PERSONAL_TABS_BLOCK),
  ...EXAMPLE_TABS_BLOCK.map(tab => ({ page: 'example_tabs' as const, label: tab.label, words: `example sample try tab ${tab.example?.who ?? ''}` })),
]

const PAGE_LABELS = new Map<string, string>([['profile', 'About you'], ...VISIBLE_TAB_GROUPS.flatMap(group => group.items.map(item => [item.id, item.label] as [string, string]))])

/** A page this build leaves out, or a tab that is not here, falls back to the default page. */
function visibleSettingsTab(tabId: SettingsPageRefBlock): SettingsPageRefBlock {
  if (tabId.startsWith('tab:')) return PERSONAL_TABS_BLOCK.some(tab => `tab:${tab.id}` === tabId) ? tabId : DEFAULT_SETTINGS_PAGE_BLOCK
  return isSettingsTabHiddenBlock(tabId) ? DEFAULT_SETTINGS_PAGE_BLOCK : tabId
}

/** What a page is set to, beside it on the phone's list, so the list says something before it is opened. */
function pageValue(page: SettingsPageRefBlock, now: { colorModeId: string; homePageChoice: string; explorerIconStyle: string; unread: number }): string | undefined {
  if (page === 'appearance') return UI_COLOR_MODE_OPTIONS_BLOCK.find(option => option.id === now.colorModeId)?.label
  if (page === 'writing') return ({ sans: 'Sans', serif: 'Serif', mono: 'Mono' } as const)[readMarkdownEditorSettingsBlock().documentFontFamily]
  if (page === 'home') return HOME_PAGE_CHOICES_BLOCK.find(option => option.id === now.homePageChoice)?.label
  if (page === 'folder' && now.unread > 0) return `${now.unread} not read`
  if (page === 'explorer') return now.explorerIconStyle === 'filled' ? 'Filled' : 'Outline'
  return undefined
}

/** A link that names a page (Open Connections, a Feed's settings button) opens it; on the iPhone that pushes the page rather than leaving the list on screen. */
function useLinkedPageBlock({ initialTab, openInitialTab, shell, activeTab, setActiveTab }: {
  initialTab: SettingsPageRefBlock
  openInitialTab: boolean
  shell: WorkspaceShellStateBlock
  activeTab: SettingsPageRefBlock
  setActiveTab: (page: SettingsPageRefBlock) => void
}) {
  const navigate = useNavigate()
  useEffect(() => {
    const page = visibleSettingsTab(initialTab)
    if (!openInitialTab) return setActiveTab(page)
    // Come back to by the step below: the page is there already
    if (page === activeTab && !shell.phoneListMode) return
    // From a link in another page: Back leads to that one, and its address with it, so the link works again
    shell.select(() => setActiveTab(page), () => {
      setActiveTab(activeTab)
      navigate(`/settings?tab=${encodeURIComponent(activeTab)}`)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when the link changes, not when the shell does
  }, [initialTab, openInitialTab])
}

export default function SettingsOrch({
  explorerIconStyle,
  onExplorerIconStyleChange,
  explorerFolderColorRules,
  onExplorerFolderColorRulesChange,
  explorerSelectedColor,
  onExplorerSelectedColorChange,
  schedulerSettings,
  onSchedulerSettingsChange,
  onRequestVaultSwitch,
  initialTab = DEFAULT_SETTINGS_PAGE_BLOCK,
  openInitialTab = false,
}: SettingsOrchProps) {
  const selectionColor = useSelectionColorBlock(explorerSelectedColor)
  const { colorModeId, setColorModeId, themeId, setThemeId } = useUIThemeBlock()
  const [activeTab, setActiveTab] = useState<SettingsPageRefBlock>(() => visibleSettingsTab(initialTab))
  const PlainPage = PLAIN_PAGES[activeTab]
  // The page's frame (the folded sidebar, the top bar's button, the iPad's
  // edge swipe, and the iPhone's list-then-section push) is the shared one.
  // The section list is the page on an iPhone; tapping a section pushes into it.
  const shell = useWorkspaceShellBlock({
    route: '/settings',
    chrome: settingsSidebarChromeBlock,
    label: 'Settings',
    collapsedStorageKey: 'settings_sidebar_collapsed',
  })
  const { phoneListMode, phoneDetailMode } = shell
  // Search: what is typed, what it finds, and the row a chosen result lights on its page.
  const [query, setQuery] = useState('')
  const [rowToLight, setRowToLight] = useState<string | null>(null)
  const results = useMemo(
    () => searchSettingsBlock(query, TAB_SEARCH_ENTRIES).filter(entry => PAGE_LABELS.has(entry.page)),
    [query],
  )
  const searching = query.trim().length > 0
  const [outsideChanges, setOutsideChanges] = useState(0)
  useEffect(() => {
    const again = () => setOutsideChanges(count => count + 1)
    window.addEventListener(SETTINGS_CHANGED_OUTSIDE_EVENT_BLOCK, again)
    return () => window.removeEventListener(SETTINGS_CHANGED_OUTSIDE_EVENT_BLOCK, again)
  }, [])
  const resultCountByPage = useMemo(() => {
    const counts = new Map<string, number>()
    for (const entry of results) counts.set(entry.page, (counts.get(entry.page) ?? 0) + 1)
    return counts
  }, [results])
  const homePageChoice = useHomePageChoiceBlock()
  // A personal tab can be renamed by its owner; the sidebar shows the name it has now.
  const namedTabs = useNamedPersonalTabsBlock()
  const tabNames = new Map<string, string>(namedTabs.map(tab => [`tab:${tab.id}`, tab.label]))
  const selectTab = useCallback((tabId: SettingsPageRefBlock) => {
    shell.select(() => setActiveTab(tabId))
  }, [shell])
  const openResult = useCallback((entry: SettingsSearchEntryBlock) => {
    setQuery('')
    setRowToLight(entry.label)
    selectTab(entry.page)
  }, [selectTab])
  // On the phone the list is the search's answer: a page opened from it lights its first match.
  const firstResultOn = (page: string) => results.find(entry => entry.page === page)
  useEffect(() => {
    if (!rowToLight) return
    // The page draws its rows after it opens (some load first): look a moment later.
    const timer = window.setTimeout(() => {
      lightSettingsRowBlock(document, rowToLight)
      setRowToLight(null)
    }, 350)
    return () => window.clearTimeout(timer)
  }, [rowToLight, activeTab])

  useLinkedPageBlock({ initialTab, openInitialTab, shell, activeTab, setActiveTab })



  const { unreadFiles } = useAppReportsBlock()
  const phoneValueOf = (page: SettingsPageRefBlock) => (phoneListMode ? pageValue(page, { colorModeId, homePageChoice, explorerIconStyle, unread: unreadFiles.length }) : undefined)

  // Tabs draw their own title; every other page's comes from the page list.
  const header = findSettingsPageBlock(activeTab)

  return (
    <WorkspaceShellBlock
      shell={shell}
      sidebar={(
        <WorkspaceSidebarBlock
          title="Settings"
          phoneListMode={phoneListMode}
          header={(
            <SettingsListHeaderBlock
              query={query}
              onQueryChange={setQuery}
              profileActive={activeTab === 'profile' && !searching}
              onOpenProfile={() => selectTab('profile')}
              phone={phoneListMode}
            />
          )}
          sections={VISIBLE_TAB_GROUPS
            .map(group => ({ ...group, items: searching ? group.items.filter(item => resultCountByPage.has(item.id)) : group.items }))
            .filter(group => group.items.length > 0)
            .map(group => ({
              id: group.heading,
              label: group.heading,
              items: group.items.map(tab => {
                const count = resultCountByPage.get(tab.id)
                const value = searching ? undefined : phoneValueOf(tab.id)
                return {
                  id: tab.id,
                  label: tab.id.startsWith('tab:') ? tabNames.get(tab.id) ?? tab.label : tab.label,
                  icon: tab.icon,
                  phoneLeading: tab.icon && tab.tone ? <SettingsTileBlock icon={tab.icon} tone={tab.tone} /> : undefined,
                  trailing: count ? <span className="tabular-nums">{count}</span> : undefined,
                  phoneTrailing: count ? <span className="tabular-nums">{count}</span> : value,
                  active: !searching && activeTab === tab.id,
                  onSelect: () => {
                    const first = searching ? firstResultOn(tab.id) : undefined
                    if (first) openResult(first)
                    else selectTab(tab.id)
                  },
                }
              }),
            }))}
        />
      )}
      paneGround=""
      paneClassName={cn(
        'px-4 py-6 lg:px-6 overscroll-contain',
        // The native dock floats over the web view; the last row needs room to scroll clear of it.
        phoneDetailMode && 'pb-[calc(var(--ltm-safe-bottom,0px)+5.5rem)]',
      )}
    >
      {/* Where a list's "saved, Undo" notice shows. */}
      <TabNoticeHostBlock />
      {searching && (
        <SettingsFindResultsBlock query={query} results={results} pageLabelOf={page => PAGE_LABELS.get(page) ?? page} onOpen={openResult} />
      )}
      {!searching && (
      // Drawn anew when an agent changed a setting: a page holds what it read, and would save it back.
      <PageBarBlock key={outsideChanges} title={header?.label ?? 'Settings'} ground={phoneDetailMode ? 'bg-background' : 'bg-ground'}>
      <div className="space-y-6">
      {header && <SettingsSectionHeaderBlock title={header.label} description={header.description} scope={header.device ? 'device' : undefined} />}
      {activeTab === 'appearance' && (
        <SettingsAppearanceSectionBlock
          colorModeId={colorModeId}
          explorerSelectedColor={explorerSelectedColor}
          onExplorerSelectedColorChange={onExplorerSelectedColorChange}
          selectionColor={selectionColor}
          setColorModeId={setColorModeId}
          setThemeId={setThemeId}
          themeId={themeId}
        />
      )}
      {activeTab === 'writing' && <SettingsWritingSectionBlock />}
      {activeTab === 'home' && <SettingsHomeSectionBlock />}
      {activeTab === 'explorer' && (
        <SettingsExplorerSectionBlock
          explorerFolderColorRules={explorerFolderColorRules}
          explorerIconStyle={explorerIconStyle}
          onExplorerFolderColorRulesChange={onExplorerFolderColorRulesChange}
          onExplorerIconStyleChange={onExplorerIconStyleChange}
        />
      )}
      {activeTab === 'ai_activity' && <SettingsAiActivitySectionBlock />}
      {activeTab === 'profile' && <SettingsProfileSectionBlock />}
      {activeTab === 'ai' && <SettingsAiSectionBlock />}
      {activeTab === 'accounts' && <SettingsAccountsSectionBlock />}
      {activeTab.startsWith('tab:') && <PersonalTabSettingsBlock tabId={activeTab.slice(4)} />}

      {activeTab === 'rss' && <SettingsRssSectionBlock />}
      {activeTab === 'projects' && (
        <>
          <AiActivityProjectMappingSettingsBlock />
          <ProjectsSettingsBlock />
        </>
      )}
      {activeTab === 'folder' && <SettingsVaultSectionBlock onRequestVaultSwitch={onRequestVaultSwitch} />}
      {PlainPage && <PlainPage />}
      {activeTab === 'advanced' && <SettingsAdvancedSectionBlock schedulerSettings={schedulerSettings} onSchedulerSettingsChange={onSchedulerSettingsChange} />}
      </div>
      </PageBarBlock>
      )}
    </WorkspaceShellBlock>
  )
}

