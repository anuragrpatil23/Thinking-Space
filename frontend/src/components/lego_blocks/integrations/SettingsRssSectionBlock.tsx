import { useEffect, useState } from 'react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { DialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'
import { SelectFieldBlock, TextFieldBlock } from '@/components/lego_blocks/units/ui/FieldsBlock'
import { ErrorStateBlock, StateLineBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { NativeSelectBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'
import { SETTINGS_PANE_WIDTH_BLOCK, SettingsGroupBlock, SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { SettingsAddRowBlock, SettingsOpenRowBlock, SettingsPageLinkBlock, SettingsSubheadingBlock } from '@/components/lego_blocks/units/SettingsRowPartsBlock'
import RssFollowFieldBlock from './RssFollowFieldBlock'
import { useRssFeedsBlock } from '@/components/lego_blocks/hooks/shared/useRssFeedsBlock'
import { showTabErrorNoticeBlock, showTabNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import { errorWordsBlock } from '@/services/lego_blocks/units/errorWordsBlock'
import { groupPathLabelBlock, orderGroupsBlock } from '@/services/lego_blocks/units/groupTreeBlock'
import { addRssFeedOrch, addRssFeedGroupOrch, prefsToChangeOrch, readRssFeedPreferencesOrch, removeRssFeedOrch, removeRssFeedGroupOrch, updateRssFeedOrch, updateRssFeedGroupOrch, updateRssPresetTagsOrch } from '@/services/orchestrators/rssFeedOrch'
import { getRssRetentionDaysBlock, setRssRetentionDaysBlock } from '@/services/lego_blocks/units/rssRetentionBlock'
import { type RssFeedPreferencesBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import { splitTagInputBlock, tagLookupKeyBlock } from '@/services/lego_blocks/units/tagBlock'
import TagLabelBlock from '@/components/lego_blocks/units/TagLabelBlock'

const RETENTION_OPTIONS = [7, 14, 30, 60, 90, 180] as const
const NO_GROUP = '__none__'
interface FeedDraftBlock { id: string; url: string; title: string; groupId: string }
interface GroupDraftBlock { id: string | null; name: string; parentGroupId: string }

const hostOf = (url: string) => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')

/** Under a feed's name: where it is, and that it does not load. */
function FeedLineBlock({ host, trouble }: { host: string; trouble: string | null }) {
  return <>{host}{trouble && <span className="block text-warning">{trouble}</span>}</>
}

/** Settings ▸ Feed: what you follow, as one list under its groups; the quick tags; and how long articles are kept. */
export function SettingsRssSectionBlock() {
  const [prefs, setPrefs] = useState<RssFeedPreferencesBlock | null>(null)
  const [feed, setFeed] = useState<FeedDraftBlock | null>(null)
  const [group, setGroup] = useState<GroupDraftBlock | null>(null)
  const [tagsOpen, setTagsOpen] = useState(false)
  const [tagDraft, setTagDraft] = useState('')
  const [retentionDays, setRetentionDays] = useState<number>(() => getRssRetentionDaysBlock())

  // What came of fetching each, as the Feed itself has it.
  const { feeds: fetched } = useRssFeedsBlock()
  const troubleOf = (id: string) => {
    const result = fetched.find(entry => entry.feedId === id)
    return result?.error ? `${result.items.length === 0 ? 'Not fetched yet' : 'Not loading now'}: ${errorWordsBlock(result.error)}` : null
  }

  const [unreadable, setUnreadable] = useState<string | null>(null)
  const load = () => {
    prefsToChangeOrch().then(read => { setPrefs(read); setUnreadable(null) }, (error: unknown) => setUnreadable(error instanceof Error ? error.message : String(error)))
  }
  useEffect(load, [])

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
    <SettingsOpenRowBlock key={entry.id} label={entry.title || hostOf(entry.url)} description={<FeedLineBlock host={hostOf(entry.url)} trouble={troubleOf(entry.id)} />} onOpen={() => setFeed({ id: entry.id, url: entry.url, title: entry.title, groupId: entry.groupId && groupIds.has(entry.groupId) ? entry.groupId : NO_GROUP })} />
  )
  if (unreadable) return <div className={SETTINGS_PANE_WIDTH_BLOCK}><ErrorStateBlock title="Your feeds could not be read" description={unreadable} onRetry={load} /></div>
  return (
    <>
      <SettingsGroupBlock heading="What you follow">
        <RssFollowFieldBlock onFollowed={load} className="px-3.5 py-2.5" />
        {!prefs && <StateLineBlock kind="waiting">Reading your feeds</StateLineBlock>}
        {loose.map(feedRow)}
        {groups.map(entry => (
          <div key={entry.id} className="divide-y divide-border/60">
            <SettingsSubheadingBlock action={<Button type="button" variant="outline" aria-label={`Edit group ${entry.name}`} onClick={() => setGroup({ id: entry.id, name: entry.name, parentGroupId: entry.parentGroupId ?? NO_GROUP })}>Edit group</Button>}>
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
              <Button type="button" variant="outline" destructive className="mr-auto" onClick={() => { void unfollow(feed) }}>Stop following</Button>
              <Button type="button" variant="outline" onClick={() => setFeed(null)}>Cancel</Button>
              <Button type="submit" disabled={!feed.title.trim()}>Save</Button>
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
              {group.id && <Button type="button" variant="outline" destructive className="mr-auto" onClick={() => { void run(() => removeRssFeedGroupOrch(group.id as string)) }}>Remove group</Button>}
              <Button type="button" variant="outline" onClick={() => setGroup(null)}>Cancel</Button>
              <Button type="submit" disabled={!group.name.trim()}>{group.id ? 'Save' : 'Add group'}</Button>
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
          footer={<Button type="button" onClick={() => setTagsOpen(false)}>Done</Button>}
        >
          {presetTags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {presetTags.map(tag => (
                <TagLabelBlock key={tag} tag={tag} color={tagColors[tagLookupKeyBlock(tag)]} onRemove={() => removeTag(tag)} />
              ))}
            </div>
          )}
          <div className="flex items-end gap-2">
            <TextFieldBlock className="flex-1" label="Add tags" value={tagDraft} placeholder="read later, markets" onChange={setTagDraft} />
            <Button type="submit" variant="outline" disabled={!tagDraft.trim()}>Add</Button>
          </div>
        </DialogBlock>
      )}
    </>
  )
}
