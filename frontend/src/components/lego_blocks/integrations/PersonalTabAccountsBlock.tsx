import { lazy, Suspense } from 'react'
import { SettingsGroupBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { PERSONAL_TABS_BLOCK } from '@/components/lego_blocks/units/personalTabsBlock'
import { PersonalTabBoundary } from './PersonalTabHostBlock'

const TABS_WITH_ACCOUNTS = PERSONAL_TABS_BLOCK.flatMap(tab => tab.accounts ? [{ id: tab.id, label: tab.label, Rows: lazy(tab.accounts) }] : [])

/**
 * Settings ▸ Accounts ▸ Used by your tabs: the rows each personal tab gives as `accounts`. The rows
 * are the tab's code, so each set is behind its tab's boundary. A tab may have nothing to show on
 * this device (a sign-in only a Mac can keep); with no row at all, the group is not drawn.
 */
export default function PersonalTabAccountsBlock() {
  if (TABS_WITH_ACCOUNTS.length === 0) return null
  return (
    <SettingsGroupBlock heading="Used by your tabs" className="[&:not(:has(button))]:hidden">
      {TABS_WITH_ACCOUNTS.map(({ id, label, Rows }) => (
        <PersonalTabBoundary key={id} label={label}>
          <Suspense fallback={null}><Rows /></Suspense>
        </PersonalTabBoundary>
      ))}
    </SettingsGroupBlock>
  )
}
