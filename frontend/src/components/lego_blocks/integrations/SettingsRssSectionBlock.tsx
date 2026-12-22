import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { DialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'
import { SelectFieldBlock, TextFieldBlock } from '@/components/lego_blocks/units/ui/FieldsBlock'
import { NativeSelectBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'
import { SettingsGroupBlock, SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { SettingsAddRowBlock, SettingsOpenRowBlock, SettingsPageLinkBlock, SettingsSubheadingBlock } from '@/components/lego_blocks/units/SettingsRowPartsBlock'
import { SettingsTextInputBlock } from '@/components/lego_blocks/units/SettingsTextInputBlock'
import { showTabErrorNoticeBlock, showTabNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import { groupPathLabelBlock, orderGroupsBlock } from '@/services/lego_blocks/units/groupTreeBlock'
import { addRssFeedOrch, addRssFeedGroupOrch, readRssFeedPreferencesOrch, removeRssFeedOrch, removeRssFeedGroupOrch, updateRssFeedOrch, updateRssFeedGroupOrch, updateRssPresetTagsOrch } from '@/services/orchestrators/rssFeedOrch'
import { getRssRetentionDaysBlock, setRssRetentionDaysBlock } from '@/services/lego_blocks/units/rssRetentionBlock'
import { type RssFeedPreferencesBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import { splitTagInputBlock, tagColorClassBlock, tagColorStyleBlock, tagLookupKeyBlock } from '@/services/lego_blocks/units/tagBlock'

const RETENTION_OPTIONS = [7, 14, 30, 60, 90, 180] as const
const NO_GROUP = '__none__'
interface FeedDraftBlock { id: string; url: string; title: string; groupId: string }
interface GroupDraftBlock { id: string | null; name: string; parentGroupId: string }

const hostOf = (url: string) => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')

/** Settings ▸ Feed: what you follow, as one list under its groups; the quick tags; and how long articles are kept. */
export function SettingsRssSectionBlock() {
  const [prefs, setPrefs] = useState<RssFeedPreferencesBlock | null>(null)
  const [newUrl, setNewUrl] = useState('')
  const [adding, setAdding] = useState(false)
  const [feed, setFeed] = useState<FeedDraftBlock | null>(null)
  const [group, setGroup] = useState<GroupDraftBlock | null>(null)
  const [tagsOpen, setTagsOpen] = useState(false)
  const [tagDraft, setTagDraft] = useState('')
  const [retentionDays, setRetentionDays] = useState<number>(() => getRssRetentionDaysBlock())

  useEffect(() => { void readRssFeedPreferencesOrch().then(setPrefs) }, [])

  const groups = orderGroupsBlock(prefs?.groups ?? [])
  const groupIds = new Set(groups.map(entry => entry.id))
  const feeds = prefs?.feeds ?? []
  const loose = feeds.filter(entry => !entry.groupId || !groupIds.has(entry.groupId))
  const presetTags = prefs?.presetTags ?? []
  const tagColors = prefs?.tagColors ?? {}
  const groupOptions = [{ value: NO_GROUP, label: 'No group' }, ...groups.map(entry => ({ value: entry.id, label: groupPathLabelBlock(groups, entry.id) }))]

  /** Does it, closes the sheet, and shows the list as it now is; a failure leaves the sheet open. */
  const run = async (what: () => Promise<unknown>): Promise<boolean> => {
    try {
      await what()
      setFeed(null)
      setGroup(null)
      setPrefs(await readRssFeedPreferencesOrch())
      return true
    } catch (error) {
      showTabErrorNoticeBlock('Could not save the Feed’s settings', error)
      return false
    }
  }
  const follow = async () => {
    const url = newUrl.trim()
    if (!url || adding) return
    setAdding(true)
    if (await run(() => addRssFeedOrch(url, undefined))) setNewUrl('')
    setAdding(false)
  }
  const saveFeed = () => {
    if (!feed?.title.trim()) return
    void run(() => updateRssFeedOrch(feed.id, { title: feed.title.trim(), groupId: feed.groupId === NO_GROUP ? null : feed.groupId }))
  }
  const unfollow = async (gone: FeedDraftBlock) => {
    if (await run(() => removeRssFeedOrch(gone.id))) {
      showTabNoticeBlock({
        text: `Stopped following ${gone.title}.`,
        action: { label: 'Undo', run: async () => { await run(async () => { const back = await addRssFeedOrch(gone.url, gone.title); if (gone.groupId !== NO_GROUP) await updateRssFeedOrch(back.id, { groupId: gone.groupId }) }) } },
      })
    }
  }
  const saveGroup = () => {
    if (!group?.name.trim()) return
    void run(() => group.id ? updateRssFeedGroupOrch(group.id, { name: group.name.trim() }) : addRssFeedGroupOrch(group.name.trim(), group.parentGroupId === NO_GROUP ? null : group.parentGroupId))
  }
  const addTags = async () => {
    const incoming = splitTagInputBlock(tagDraft).filter(tag => !presetTags.includes(tag))
    setTagDraft('')
    if (incoming.length > 0) await run(() => updateRssPresetTagsOrch([...presetTags, ...incoming], tagColors))
  }
  const removeTag = (tag: string) => {
    const colors = { ...tagColors }
    delete colors[tagLookupKeyBlock(tag)]
    void run(() => updateRssPresetTagsOrch(presetTags.filter(entry => entry !== tag), colors))
  }

  const feedRow = (entry: RssFeedPreferencesBlock['feeds'][number]) => (
    <SettingsOpenRowBlock key={entry.id} label={entry.title || hostOf(entry.url)} description={hostOf(entry.url)} onOpen={() => setFeed({ id: entry.id, url: entry.url, title: entry.title, groupId: entry.groupId && groupIds.has(entry.groupId) ? entry.groupId : NO_GROUP })} />
  )
  return (
    <>
      <SettingsGroupBlock heading="What you follow">
        <div className="flex items-center gap-2 px-3.5 py-2.5">
          <SettingsTextInputBlock value={newUrl} onChange={setNewUrl} onCommit={() => { void follow() }} placeholder="Paste a feed’s address" ariaLabel="Feed address" inputMode="url" className="min-w-0 flex-1" />
          <Button type="button" size="sm" variant="outline" onClick={() => { void follow() }} disabled={!newUrl.trim() || adding}>{adding ? 'Adding…' : 'Follow'}</Button>
        </div>
        {loose.map(feedRow)}
        {groups.map(entry => (
          <div key={entry.id} className="divide-y divide-border/60">
            <SettingsSubheadingBlock action={<Button type="button" size="sm" variant="ghost" onClick={() => setGroup({ id: entry.id, name: entry.name, parentGroupId: entry.parentGroupId ?? NO_GROUP })}>Edit group</Button>}>
              {groupPathLabelBlock(groups, entry.id)}
            </SettingsSubheadingBlock>
            {feeds.filter(item => item.groupId === entry.id).map(feedRow)}
          </div>
        ))}
        <SettingsAddRowBlock label="New group" onAdd={() => setGroup({ id: null, name: '', parentGroupId: NO_GROUP })} />
      </SettingsGroupBlock>

      <SettingsGroupBlock>
        <SettingsOpenRowBlock label="Quick tags" description={presetTags.length > 0 ? presetTags.join(', ') : 'One tap to tag an article'} onOpen={() => setTagsOpen(true)} />
      </SettingsGroupBlock>

      <SettingsGroupBlock scope="device">
        <SettingsRowBlock
          inline
          label="Keep articles for"
          description="Anything you tagged or kept stays."
          control={(
            <NativeSelectBlock value={retentionDays} aria-label="Keep articles for" onChange={(event) => { const days = Number(event.target.value); setRetentionDays(days); setRssRetentionDaysBlock(days) }}>
              {/* A number set some other way is shown as it is, not quietly changed. */}
              {[...new Set([...RETENTION_OPTIONS, retentionDays])].sort((a, b) => a - b).map(days => <option key={days} value={days}>{days} days</option>)}
            </NativeSelectBlock>
          )}
        />
      </SettingsGroupBlock>

      <SettingsPageLinkBlock to="ai">Article points and story cards by AI are on the AI page.</SettingsPageLinkBlock>

      {feed && (
        <DialogBlock
          title="Feed"
          description={<span className="break-all">{feed.url}</span>}
          onClose={() => setFeed(null)}
          onSubmit={saveFeed}
          footer={(
            <>
              <Button type="button" size="sm" variant="ghost" className="mr-auto text-destructive hover:text-destructive" onClick={() => { void unfollow(feed) }}>Stop following</Button>
              <Button type="button" size="sm" variant="outline" onClick={() => setFeed(null)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={!feed.title.trim()}>Save</Button>
            </>
          )}
        >
          <TextFieldBlock label="Name" value={feed.title} onChange={title => setFeed({ ...feed, title })} />
          {groups.length > 0 && <SelectFieldBlock label="Group" value={feed.groupId} onChange={groupId => setFeed({ ...feed, groupId })} options={groupOptions} />}
        </DialogBlock>
      )}

      {group && (
        <DialogBlock
          title={group.id ? 'Group' : 'New group'}
          description={group.id ? 'Removing a group keeps its feeds and removes the groups inside it.' : undefined}
          onClose={() => setGroup(null)}
          onSubmit={saveGroup}
          footer={(
            <>
              {group.id && <Button type="button" size="sm" variant="ghost" className="mr-auto text-destructive hover:text-destructive" onClick={() => { void run(() => removeRssFeedGroupOrch(group.id as string)) }}>Remove group</Button>}
              <Button type="button" size="sm" variant="outline" onClick={() => setGroup(null)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={!group.name.trim()}>{group.id ? 'Save' : 'Add group'}</Button>
            </>
          )}
        >
          <TextFieldBlock label="Name" value={group.name} autoFocus onChange={name => setGroup({ ...group, name })} />
          {!group.id && groups.length > 0 && <SelectFieldBlock label="Inside" value={group.parentGroupId} onChange={parentGroupId => setGroup({ ...group, parentGroupId })} options={groupOptions} />}
        </DialogBlock>
      )}

      {tagsOpen && (
        <DialogBlock
          title="Quick tags"
          description="Shown as buttons when you tag an article."
          onClose={() => setTagsOpen(false)}
          onSubmit={() => { void addTags() }}
          footer={<Button type="button" size="sm" onClick={() => setTagsOpen(false)}>Done</Button>}
        >
          {presetTags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {presetTags.map(tag => (
                <span key={tag} className={cn('inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-label', tagColorClassBlock(tag, 'solid'))} style={tagColorStyleBlock(tag, 'solid', tagColors[tagLookupKeyBlock(tag)])}>
                  {tag}
                  <button type="button" onClick={() => removeTag(tag)} aria-label={`Remove ${tag}`}><X className="h-3 w-3" aria-hidden /></button>
                </span>
              ))}
            </div>
          )}
          <div className="flex items-end gap-2">
            <TextFieldBlock className="flex-1" label="Add tags" value={tagDraft} placeholder="read later, markets" onChange={setTagDraft} />
            <Button type="submit" size="sm" variant="outline" className="h-9" disabled={!tagDraft.trim()}>Add</Button>
          </div>
        </DialogBlock>
      )}
    </>
  )
}
