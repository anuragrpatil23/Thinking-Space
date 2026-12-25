import { KeyRound } from 'lucide-react'
import { EmptyStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { SettingsGroupBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { useAiAccessBlock } from '@/components/lego_blocks/hooks/shared/useAiAccessBlock'
import AccountConnectionsBlock from '@/components/lego_blocks/integrations/AccountConnectionsBlock'
import AiConnectionsBlock from '@/components/lego_blocks/integrations/AiConnectionsBlock'
import AiSignInTransferSettingsBlock from '@/components/lego_blocks/integrations/AiSignInTransferSettingsBlock'
import PersonalTabAccountsBlock from '@/components/lego_blocks/integrations/PersonalTabAccountsBlock'
import { thisDeviceLabelBlock } from '@/services/lego_blocks/units/thisDeviceLabelBlock'
import { isGithubReposOfferedOrch } from '@/services/orchestrators/githubReposOrch'

/** Settings ▸ Accounts: every key and sign-in, whoever uses it. The one place in the app to type a secret. */
export default function SettingsAccountsSectionBlock() {
  const { native, snapshot, checking, refresh } = useAiAccessBlock()
  const device = thisDeviceLabelBlock().replace(/^This /, 'this ')
  const hasServices = isGithubReposOfferedOrch()
  return (
    <>
      {!native && !hasServices && <EmptyStateBlock icon={KeyRound} title="No accounts here" description="The web app keeps no keys and no sign-ins. They are in the Mac, Windows, iPhone and iPad apps." />}
      {native && (
        <SettingsGroupBlock heading="AI">
          <AiConnectionsBlock snapshot={snapshot} refreshing={checking} onRefresh={() => { void refresh() }} onChanged={refresh} />
        </SettingsGroupBlock>
      )}
      {hasServices && (
        <SettingsGroupBlock heading="Services" footnote={native ? undefined : `Kept on ${device} only, never in your Thinking Space folder.`}>
          <AccountConnectionsBlock />
        </SettingsGroupBlock>
      )}
      <PersonalTabAccountsBlock />
      {native && <AiSignInTransferSettingsBlock onChanged={() => { void refresh() }} />}
    </>
  )
}
