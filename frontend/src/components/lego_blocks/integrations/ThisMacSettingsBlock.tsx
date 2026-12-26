import { Button } from '@/components/lego_blocks/units/ui/button'
import { Switch } from '@/components/lego_blocks/units/ui/switch'
import { SettingsGroupBlock, SettingsRowBlock, SETTINGS_PANE_WIDTH_BLOCK } from '@/components/lego_blocks/units/SettingsGroupBlock'
import ThisMacProblemsBlock from '@/components/lego_blocks/units/ThisMacProblemsBlock'
import { useThisMacBlock } from '@/components/lego_blocks/hooks/shared/useThisMacBlock'
import { cn } from '@/lib/utils'
import type { ThisMacRowBlock } from '@/services/lego_blocks/units/thisMacWordsBlock'

const GROUPS: ThisMacRowBlock['group'][] = ['Keeping it going', 'Claude sessions', 'iPhone and iPad', 'At set times', 'Telling you']

/** Settings ▸ This Mac: everything that runs by itself on this Mac, also while the app is closed, and its switches. */
export default function ThisMacSettingsBlock() {
  const mac = useThisMacBlock()
  if (mac.why) return <SettingsGroupBlock><SettingsRowBlock description={mac.why === 'not-a-mac' ? 'These work on Macs only.' : 'These can be switched in the installed app only.'} /></SettingsGroupBlock>
  if (!mac.rows || !mac.checkedAt) return null
  const rows = mac.rows
  return (
    <>
      <ThisMacProblemsBlock rows={rows} now={mac.checkedAt} className={cn(SETTINGS_PANE_WIDTH_BLOCK, 'rounded-panel border border-border/60 px-3.5 py-3', rows.every(({ problem }) => !problem) && 'bg-card')} />
      {GROUPS.map((group) => {
        const own = rows.filter(row => row.group === group)
        return own.length > 0 && (
          <SettingsGroupBlock key={group} heading={group}>
            {own.map(row => <RowBlock key={row.id} row={row} mac={mac} />)}
            {group === 'Keeping it going' && !mac.hasModel && (
              <SettingsRowBlock label="Local model" description="A model that already starts by itself on this Mac: link its folder to switch it here." control={<Button type="button" variant="outline" busy={mac.busy === 'link'} busyLabel="Choosing…" onClick={() => { void mac.linkModel() }}>Link folder…</Button>} />
            )}
          </SettingsGroupBlock>
        )
      })}
    </>
  )
}

function RowBlock({ row, mac }: { row: ThisMacRowBlock; mac: ReturnType<typeof useThisMacBlock> }) {
  const flip = row.switch
  const isBusy = flip !== undefined && mac.busy === flip.id
  return (
    <SettingsRowBlock
      as={flip && row.id !== 'model' ? 'label' : 'div'}
      inline
      label={row.label}
      description={row.id === 'lid' && isBusy ? 'Waiting for your Mac’s password…' : row.problem ? <span className="text-warning">{row.says}</span> : row.says}
      control={(
        <>
          {row.id === 'model' && <Button type="button" variant="link" disabled={mac.busy !== null} onClick={() => { void mac.unlinkModel() }}>Unlink</Button>}
          {row.canRenew && <Button type="button" variant="outline" busy={mac.busy === 'renew-now'} busyLabel="Asking…" onClick={() => { void mac.renewNow() }}>Renew now</Button>}
          {flip && <Switch checked={flip.isOn} disabled={!flip.canChange || mac.busy !== null} onCheckedChange={(on) => { void mac.change(flip.id, on) }} aria-label={row.label} />}
        </>
      )}
    />
  )
}
