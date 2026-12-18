import { lazy, Suspense, type ComponentType } from 'react'
import { PERSONAL_TABS_BLOCK } from '@/components/lego_blocks/units/personalTabsBlock'
import { SettingsSectionHeaderBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { LoadingStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { PersonalTabBoundary } from './PersonalTabHostBlock'

// A personal tab's own page in Settings ("Your tabs"), when its tab.tsx gives `settings`. The app
// draws the heading (the tab's name and sentence); the tab draws the rest, from the kit's
// SettingsGroupBlock and SettingsRowBlock. Code the app did not ship, so behind the tab's boundary.

const pages = new Map<string, ComponentType>()

export function PersonalTabSettingsBlock({ tabId }: { tabId: string }) {
  const tab = PERSONAL_TABS_BLOCK.find(t => t.id === tabId)
  if (!tab?.settings) return null
  let Page = pages.get(tab.id)
  if (!Page) {
    Page = lazy(tab.settings)
    pages.set(tab.id, Page)
  }
  return (
    <>
      <SettingsSectionHeaderBlock title={tab.label} description={tab.description} />
      <PersonalTabBoundary key={tab.id} label={tab.label}>
        <Suspense fallback={<LoadingStateBlock />}>
          <Page />
        </Suspense>
      </PersonalTabBoundary>
    </>
  )
}
