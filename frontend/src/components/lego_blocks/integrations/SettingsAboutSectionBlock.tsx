import { Button } from '@/components/lego_blocks/units/ui/button'
import { SettingsGroupBlock, SettingsRowBlock, SETTINGS_PANE_WIDTH_BLOCK } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { SettingsFoldRowBlock } from '@/components/lego_blocks/units/SettingsRowPartsBlock'
import { ProblemsSettingsBlock } from '@/components/lego_blocks/integrations/ProblemsSettingsBlock'
import { AppBrandGlyph } from '@/components/lego_blocks/units/appShellNavIconsBlock'
import { cn } from '@/lib/utils'
import { APP_NAME_BLOCK, BUILT_ON_BLOCK, PLATFORM_NAME_BLOCK } from '@/services/lego_blocks/units/appNameBlock'
import { showTabErrorNoticeBlock, showTabNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'

/** Settings ▸ About: the app's version; what it is built on, folded, with a copy for a bug report. */
export function SettingsAboutSectionBlock() {
  const versions = window.electronAPI?.versions
  const parts: Array<[string, string]> = versions
    ? [['Electron', versions.electron], ['Chromium', versions.chrome], ['Node.js', versions.node], ['V8', versions.v8]]
    : []
  const copy = async () => {
    try {
      await navigator.clipboard.writeText([[PLATFORM_NAME_BLOCK, versions?.app ?? ''], ...parts].map(([name, value]) => `${name} ${value}`).join('\n'))
      showTabNoticeBlock({ text: 'Version details copied.' })
    } catch (error) {
      showTabErrorNoticeBlock('Could not copy', error)
    }
  }
  return (
    <>
      <div className={cn(SETTINGS_PANE_WIDTH_BLOCK, 'flex flex-col items-center gap-1 py-4 text-center')} data-settings-label="Version">
        <AppBrandGlyph className="mb-2 h-16 w-16" />
        <p className="text-title font-semibold text-foreground">{APP_NAME_BLOCK}{APP_NAME_BLOCK !== PLATFORM_NAME_BLOCK && `, ${BUILT_ON_BLOCK}`}</p>
        <p className="text-body text-muted-foreground">{versions ? `Version ${versions.app}` : 'The desktop app shows its version here.'}</p>
      </div>
      {versions && (
        <SettingsGroupBlock>
          <SettingsFoldRowBlock label="What it is built on" description="Electron, Chromium, Node.js, V8">
            {parts.map(([name, value]) => <SettingsRowBlock key={name} label={name} control={<span className="text-body tabular-nums text-muted-foreground">{value}</span>} />)}
          </SettingsFoldRowBlock>
          <SettingsRowBlock inline label="Copy version details" description="For a bug report." control={<Button type="button" variant="outline" onClick={() => { void copy() }}>Copy</Button>} />
        </SettingsGroupBlock>
      )}
      <ProblemsSettingsBlock />
      <SettingsGroupBlock>
        <SettingsRowBlock label="Name and icon" description="An app you build from source can have its own. Ask your AI agent to change them; the new ones show the next time the app is built and installed." />
      </SettingsGroupBlock>
    </>
  )
}
