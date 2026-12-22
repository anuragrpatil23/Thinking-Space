import { lazy, Suspense, type ComponentType } from 'react'
import { PERSONAL_TABS_BLOCK } from '@/components/lego_blocks/units/personalTabsBlock'
import { usePersonalTabNameBlock } from '@/components/lego_blocks/hooks/usePersonalTabNameBlock'
import { SettingsSectionHeaderBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { LoadingStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { PersonalTabBoundary } from './PersonalTabHostBlock'
import BackgroundSyncSettingsBlock from './BackgroundSyncSettingsBlock'
import PersonalTabNameSettingsBlock from './PersonalTabNameSettingsBlock'
import PersonalTabFoldersSettingsBlock from './PersonalTabFoldersSettingsBlock'

// A personal tab's page in Settings ("Your tabs"). The app draws the heading (the tab's name and
// sentence) the switch for syncing in the background when the tab syncs, and the tab's folders
// (PersonalTabFoldersSettingsBlock), its name and icon (PersonalTabNameSettingsBlock); when its
// tab.tsx gives `settings`, the tab draws its own part too, from the kit's SettingsGroupBlock and
// SettingsRowBlock. That part is code the app did not ship, so it is behind the tab's boundary.

const pages = new Map<string, ComponentType>()

export function PersonalTabSettingsBlock({ tabId }: { tabId: string }) {
  const tab = PERSONAL_TABS_BLOCK.find(t => t.id === tabId)
  const label = usePersonalTabNameBlock(tabId, tab?.label ?? '')
  if (!tab) return null
  let Page = pages.get(tab.id)
  if (!Page && tab.settings) {
    Page = lazy(tab.settings)
    pages.set(tab.id, Page)
  }
  return (
    <>
      <SettingsSectionHeaderBlock title={label} description={tab.description} />
      {Page && (
        <PersonalTabBoundary key={tab.id} label={label}>
          <Suspense fallback={<LoadingStateBlock />}>
            <Page />
          </Suspense>
        </PersonalTabBoundary>
      )}
      {tab.sync && <BackgroundSyncSettingsBlock key={`${tab.id}:sync`} id={tab.id} label={label} />}
      <PersonalTabNameSettingsBlock key={`${tab.id}:name`} tab={tab} />
      <PersonalTabFoldersSettingsBlock tabId={tab.id} />
    </>
  )
}
