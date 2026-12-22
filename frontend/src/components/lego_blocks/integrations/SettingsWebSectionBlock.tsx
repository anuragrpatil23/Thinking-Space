import { useEffect, useState } from 'react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { DialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'
import { SelectFieldBlock, TextFieldBlock } from '@/components/lego_blocks/units/ui/FieldsBlock'
import { SettingsGroupBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { SettingsAddRowBlock, SettingsOpenRowBlock, SettingsSubheadingBlock } from '@/components/lego_blocks/units/SettingsRowPartsBlock'
import { showTabErrorNoticeBlock, showTabNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import { orderGroupsBlock, groupPathLabelBlock } from '@/services/lego_blocks/units/groupTreeBlock'
import { addWebSiteOrch, addWebSiteGroupOrch, readWebSitePreferencesOrch, removeWebSiteOrch, removeWebSiteGroupOrch, updateWebSiteOrch, updateWebSiteGroupOrch } from '@/services/orchestrators/webSiteOrch'
import { type WebSitePreferencesBlock } from '@/services/lego_blocks/units/webSiteBlock'

const NO_GROUP = '__none__'
interface SiteDraftBlock { id: string | null; url: string; name: string; groupId: string }
interface GroupDraftBlock { id: string | null; name: string; parentGroupId: string }

const hostOf = (url: string) => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')

/** Settings ▸ Home, the sites a web card can show: one list under its groups; a site or a group opens to be changed. */
export function SettingsWebSectionBlock() {
  const [prefs, setPrefs] = useState<WebSitePreferencesBlock>({ bookmarks: [], groups: [] })
  const [site, setSite] = useState<SiteDraftBlock | null>(null)
  const [group, setGroup] = useState<GroupDraftBlock | null>(null)

  const refresh = async () => setPrefs(await readWebSitePreferencesOrch())
  useEffect(() => { void readWebSitePreferencesOrch().then(setPrefs) }, [])
  /** Does it, closes the sheet, and shows the list as it now is; a failure leaves the sheet open. */
  const run = async (what: () => Promise<unknown>) => {
    try {
      await what()
      setSite(null)
      setGroup(null)
      await refresh()
    } catch (error) {
      showTabErrorNoticeBlock('Could not save the sites', error)
    }
  }

  const saveSite = () => {
    if (!site?.url.trim()) return
    const groupId = site.groupId === NO_GROUP ? null : site.groupId
    const url = site.url.trim()
    const name = site.name.trim() || hostOf(url)
    void run(() => site.id ? updateWebSiteOrch(site.id, { url, name, groupId }) : addWebSiteOrch(name, url, groupId))
  }
  const removeSite = (id: string) => {
    const gone = prefs.bookmarks.find(entry => entry.id === id)
    void run(() => removeWebSiteOrch(id)).then(() => {
      // Put back as a new entry: its sign-in was the old entry's.
      if (gone) showTabNoticeBlock({ text: `Removed ${gone.name}.`, action: { label: 'Undo', run: () => run(() => addWebSiteOrch(gone.name, gone.url, gone.groupId)) } })
    })
  }
  const saveGroup = () => {
    if (!group?.name.trim()) return
    void run(() => group.id ? updateWebSiteGroupOrch(group.id, group.name.trim()) : addWebSiteGroupOrch(group.name.trim(), group.parentGroupId === NO_GROUP ? null : group.parentGroupId))
  }

  const groups = orderGroupsBlock(prefs.groups)
  const groupIds = new Set(prefs.groups.map(entry => entry.id))
  const loose = prefs.bookmarks.filter(entry => !entry.groupId || !groupIds.has(entry.groupId))
  const groupOptions = [{ value: NO_GROUP, label: 'No group' }, ...groups.map(entry => ({ value: entry.id, label: groupPathLabelBlock(prefs.groups, entry.id) }))]
  const siteRow = (entry: WebSitePreferencesBlock['bookmarks'][number]) => (
    <SettingsOpenRowBlock key={entry.id} label={entry.name} description={hostOf(entry.url)} onOpen={() => setSite({ id: entry.id, url: entry.url, name: entry.name, groupId: entry.groupId && groupIds.has(entry.groupId) ? entry.groupId : NO_GROUP })} />
  )

  return (
    <>
      <SettingsGroupBlock heading="Web card sites" footnote="Each site keeps its own sign-in. Add a site twice to use two accounts.">
        {loose.map(siteRow)}
        {groups.map(entry => (
          <div key={entry.id} className="divide-y divide-border/60">
            <SettingsSubheadingBlock action={<Button type="button" size="sm" variant="ghost" onClick={() => setGroup({ id: entry.id, name: entry.name, parentGroupId: entry.parentGroupId ?? NO_GROUP })}>Edit group</Button>}>
              {groupPathLabelBlock(prefs.groups, entry.id)}
            </SettingsSubheadingBlock>
            {prefs.bookmarks.filter(bookmark => bookmark.groupId === entry.id).map(siteRow)}
          </div>
        ))}
        <SettingsAddRowBlock label="Add a site" onAdd={() => setSite({ id: null, url: '', name: '', groupId: NO_GROUP })} />
        <SettingsAddRowBlock label="Add a group" onAdd={() => setGroup({ id: null, name: '', parentGroupId: NO_GROUP })} />
      </SettingsGroupBlock>

      {site && (
        <DialogBlock
          title={site.id ? 'Site' : 'Add a site'}
          onClose={() => setSite(null)}
          onSubmit={saveSite}
          footer={(
            <>
              {site.id && <Button type="button" size="sm" variant="ghost" className="mr-auto text-destructive hover:text-destructive" onClick={() => removeSite(site.id as string)}>Remove site</Button>}
              <Button type="button" size="sm" variant="outline" onClick={() => setSite(null)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={!site.url.trim()}>{site.id ? 'Save' : 'Add site'}</Button>
            </>
          )}
        >
          <TextFieldBlock label="Address" type="url" value={site.url} autoFocus={!site.id} placeholder="https://github.com" onChange={url => setSite({ ...site, url })} />
          <TextFieldBlock label="Name" value={site.name} placeholder={site.url.trim() ? hostOf(site.url.trim()) : 'The site’s own address'} onChange={name => setSite({ ...site, name })} />
          {groups.length > 0 && <SelectFieldBlock label="Group" value={site.groupId} onChange={groupId => setSite({ ...site, groupId })} options={groupOptions} />}
        </DialogBlock>
      )}

      {group && (
        <DialogBlock
          title={group.id ? 'Group' : 'Add a group'}
          description={group.id ? 'Removing a group keeps its sites and removes the groups inside it.' : undefined}
          onClose={() => setGroup(null)}
          onSubmit={saveGroup}
          footer={(
            <>
              {group.id && <Button type="button" size="sm" variant="ghost" className="mr-auto text-destructive hover:text-destructive" onClick={() => { void run(() => removeWebSiteGroupOrch(group.id as string)) }}>Remove group</Button>}
              <Button type="button" size="sm" variant="outline" onClick={() => setGroup(null)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={!group.name.trim()}>{group.id ? 'Save' : 'Add group'}</Button>
            </>
          )}
        >
          <TextFieldBlock label="Name" value={group.name} autoFocus onChange={name => setGroup({ ...group, name })} />
          {!group.id && groups.length > 0 && <SelectFieldBlock label="Inside" value={group.parentGroupId} onChange={parentGroupId => setGroup({ ...group, parentGroupId })} options={groupOptions} />}
        </DialogBlock>
      )}
    </>
  )
}
