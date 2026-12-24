import { lazy, Suspense, type ComponentType } from 'react'
import { PERSONAL_TABS_BLOCK } from '@/components/lego_blocks/units/personalTabsBlock'
import { usePersonalTabNameBlock } from '@/components/lego_blocks/hooks/usePersonalTabNameBlock'
import { SettingsGroupBlock, SettingsSectionHeaderBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { LoadingStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { isElectron } from '@/services/lego_blocks/integrations/fsBlock'
import { PersonalTabBoundary } from './PersonalTabHostBlock'
import BackgroundSyncSettingsBlock from './BackgroundSyncSettingsBlock'
import PersonalTabNameSettingsBlock from './PersonalTabNameSettingsBlock'
import PersonalTabFoldersSettingsBlock from './PersonalTabFoldersSettingsBlock'

// A personal tab's page in Settings ("Your tabs"). First the tab's own part, when its tab.tsx
// gives `settings`: drawn by the tab from the kit's SettingsGroupBlock and SettingsRowBlock, code
// the app did not ship, so it is behind the tab's boundary. Then "This tab", drawn by the app for
// every tab: its name and icon, fetching while it is closed, the folders it may use. A sign-in is
// not here: a tab's `accounts` rows are on Accounts (PersonalTabAccountsBlock).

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
      <SettingsGroupBlock key={`${tab.id}:this-tab`} heading="This tab">
        <PersonalTabNameSettingsBlock tab={tab} />
        {/* Only the desktop app fetches for a closed tab. */}
        {tab.sync && isElectron() && <BackgroundSyncSettingsBlock id={tab.id} label={label} />}
        <PersonalTabFoldersSettingsBlock tabId={tab.id} />
      </SettingsGroupBlock>
    </>
  )
}
