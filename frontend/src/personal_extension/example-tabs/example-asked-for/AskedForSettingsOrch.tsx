import { SettingsGroupBlock, SettingsRowBlock, TextFieldBlock } from '@/components/kit/UIKit'
import { useTabSettingsBlock } from '@/components/kit/DataKit'
import { TabMailLabelFieldBlock, useTabMailLoginBlock } from '@/components/kit/ServiceKit'
import { CONNECT, TAB } from './askedBlock'
import { isGmail, labelIn, repoOf, wordsForLabel } from './arrivingBlock'

export default function AskedForSettingsOrch() {
  const [settings, setSettings] = useTabSettingsBlock(TAB, CONNECT)
  const mail = useTabMailLoginBlock(TAB)
  return (
    <SettingsGroupBlock heading="What comes in by itself" description="Nothing is read until you fill one in. What arrives waits under To file." footnote="A private repository needs a key, and mail needs a sign-in: both are in Accounts.">
      <SettingsRowBlock
        label="GitHub repository"
        description="New issues come in, and a release that names an issue ships its request."
        control={<TextFieldBlock value={settings.repo} onChange={repo => setSettings({ repo })} placeholder="owner/name" error={settings.repo.trim() && !repoOf(settings.repo) ? 'Write it as owner/name' : null} />}
      />
      <SettingsRowBlock
        label="Which mail"
        description="Gmail search words, such as a label you put on requests. On another mail service, a word to look for in the inbox."
        control={(
          <div className="flex flex-col gap-2">
            {mail.saved && isGmail(mail.host) && <TabMailLabelFieldBlock tab={TAB} value={labelIn(settings.mail)} onChange={label => setSettings({ mail: wordsForLabel(label) })} />}
            <TextFieldBlock value={settings.mail} onChange={words => setSettings({ mail: words })} placeholder="label:asked" />
          </div>
        )}
      />
    </SettingsGroupBlock>
  )
}
