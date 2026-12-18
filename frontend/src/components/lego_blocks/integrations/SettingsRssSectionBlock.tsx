import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { SETTINGS_CONTROL_CLASS_BLOCK, SettingsGroupBlock, SettingsRowBlock, SettingsSectionHeaderBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { addRssFeedOrch, addRssFeedGroupOrch, getRssRetentionDaysOrch, readRssFeedPreferencesOrch, removeRssFeedOrch, removeRssFeedGroupOrch, setRssRetentionDaysOrch, updateRssFeedOrch, updateRssFeedGroupOrch, updateRssPresetTagsOrch } from '@/services/orchestrators/rssFeedOrch'
import { type RssFeedPreferencesBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import { splitTagInputBlock, tagColorClassBlock, tagColorStyleBlock, tagLookupKeyBlock } from '@/services/lego_blocks/units/tagBlock'
import { SettingsTextInputBlock } from '@/components/lego_blocks/units/SettingsTextInputBlock'

/** Settings ▸ RSS feeds. Moved out of SettingsOrch.tsx unchanged (2026-12-18). */
const RETENTION_OPTIONS = [7, 14, 30, 60, 90, 180] as const

export function SettingsRssSectionBlock() {
  const [prefs, setPrefs] = useState<RssFeedPreferencesBlock | null>(null)
  const [newUrl, setNewUrl] = useState('')
  const [newTitle, setNewTitle] = useState('')
  const [newGroupName, setNewGroupName] = useState('')
  const [newGroupParent, setNewGroupParent] = useState<string | null>(null)
  const [newTagDraft, setNewTagDraft] = useState('')
  const [retentionDays, setRetentionDays] = useState<number>(() => getRssRetentionDaysOrch())

  const feeds = prefs?.feeds ?? []
  const groups = prefs?.groups ?? []
  const presetTags = prefs?.presetTags ?? []
  const presetTagColors = prefs?.tagColors ?? {}

  useEffect(() => {
    void readRssFeedPreferencesOrch().then(setPrefs)
  }, [])

  const handleAddFeed = async () => {
    const url = newUrl.trim()
    if (!url) return
    const entry = await addRssFeedOrch(url, newTitle.trim() || undefined)
    setPrefs(prev => prev ? { ...prev, feeds: [...prev.feeds, entry] } : prev)
    setNewUrl('')
    setNewTitle('')
  }

  const handleRemoveFeed = async (feedId: string) => {
    await removeRssFeedOrch(feedId)
    setPrefs(prev => prev ? { ...prev, feeds: prev.feeds.filter(f => f.id !== feedId) } : prev)
  }

  const handleUpdateFeedTitle = async (feedId: string, title: string) => {
    await updateRssFeedOrch(feedId, { title })
    setPrefs(prev => prev ? { ...prev, feeds: prev.feeds.map(f => f.id === feedId ? { ...f, title } : f) } : prev)
  }

  const handleUpdateFeedGroup = async (feedId: string, groupId: string | null) => {
    await updateRssFeedOrch(feedId, { groupId })
    setPrefs(prev => prev ? { ...prev, feeds: prev.feeds.map(f => f.id === feedId ? { ...f, groupId } : f) } : prev)
  }

  const handleAddGroup = async () => {
    const name = newGroupName.trim()
    if (!name) return
    const group = await addRssFeedGroupOrch(name, newGroupParent)
    setPrefs(prev => prev ? { ...prev, groups: [...prev.groups, group] } : prev)
    setNewGroupName('')
    setNewGroupParent(null)
  }

  const handleRemoveGroup = async (groupId: string) => {
    await removeRssFeedGroupOrch(groupId)
    setPrefs(prev => {
      if (!prev) return prev
      // Cascade: remove group + ungroup its feeds
      const idsToRemove = new Set<string>()
      function collect(id: string) {
        idsToRemove.add(id)
        for (const g of prev!.groups) if (g.parentGroupId === id) collect(g.id)
      }
      collect(groupId)
      return {
        ...prev,
        groups: prev.groups.filter(g => !idsToRemove.has(g.id)),
        feeds: prev.feeds.map(f => f.groupId && idsToRemove.has(f.groupId) ? { ...f, groupId: null } : f),
      }
    })
  }

  const handleRenameGroup = async (groupId: string, name: string) => {
    await updateRssFeedGroupOrch(groupId, { name })
    setPrefs(prev => prev ? { ...prev, groups: prev.groups.map(g => g.id === groupId ? { ...g, name } : g) } : prev)
  }

  const handleAddPresetTag = async () => {
    const incoming = splitTagInputBlock(newTagDraft).filter(t => !presetTags.includes(t))
    if (incoming.length === 0) { setNewTagDraft(''); return }
    const next = [...presetTags, ...incoming]
    await updateRssPresetTagsOrch(next, presetTagColors)
    setPrefs(prev => prev ? { ...prev, presetTags: next } : prev)
    setNewTagDraft('')
  }

  const handleRemovePresetTag = async (tag: string) => {
    const next = presetTags.filter(t => t !== tag)
    const nextColors = { ...presetTagColors }
    delete nextColors[tagLookupKeyBlock(tag)]
    await updateRssPresetTagsOrch(next, nextColors)
    setPrefs(prev => prev ? { ...prev, presetTags: next, tagColors: nextColors } : prev)
  }

  return (
    <>
      <SettingsSectionHeaderBlock
        title="RSS Feeds"
        description="RSS or Atom feed URLs. They appear in the RSS panel at the bottom of the explorer."
      />

      <SettingsGroupBlock heading="Feeds">
        {feeds.length === 0 && <SettingsRowBlock label="No feeds configured yet." />}
        {feeds.map(feed => (
          <SettingsRowBlock
            key={feed.id}
            label={(
              <SettingsTextInputBlock
                bare
                value={feed.title}
                onBlur={(next) => { void handleUpdateFeedTitle(feed.id, next) }}
                className="w-full text-body font-medium"
                placeholder="Feed title"
                ariaLabel="Feed title"
              />
            )}
            description={<span className="block truncate">{feed.url}</span>}
            control={(
              <>
                <select
                  value={feed.groupId ?? ''}
                  onChange={e => { void handleUpdateFeedGroup(feed.id, e.target.value || null) }}
                  className={SETTINGS_CONTROL_CLASS_BLOCK}
                  aria-label="Feed group"
                >
                  <option value="">No group</option>
                  {groups.map(g => (
                    <option key={g.id} value={g.id}>{g.name}</option>
                  ))}
                </select>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-8 px-2 text-destructive hover:text-destructive"
                  onClick={() => void handleRemoveFeed(feed.id)}
                >
                  Remove
                </Button>
              </>
            )}
          />
        ))}
        <SettingsRowBlock stacked className="gap-2">
          <div className="grid gap-2 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
            <SettingsTextInputBlock
              value={newUrl}
              onChange={setNewUrl}
              placeholder="https://example.com/feed.xml"
              ariaLabel="New feed URL"
              inputMode="url"
              className="w-full"
              onCommit={() => { void handleAddFeed() }}
            />
            <SettingsTextInputBlock
              value={newTitle}
              onChange={setNewTitle}
              placeholder="Title (optional — auto-detected)"
              ariaLabel="New feed title"
              className="w-full"
              onCommit={() => { void handleAddFeed() }}
            />
            <Button size="sm" className="h-8" onClick={() => void handleAddFeed()} disabled={!newUrl.trim()}>
              Add Feed
            </Button>
          </div>
        </SettingsRowBlock>
      </SettingsGroupBlock>

      <SettingsGroupBlock heading="Feed groups">
        {groups.map(g => (
          <SettingsRowBlock
            key={g.id}
            label={(
              <SettingsTextInputBlock
                bare
                value={g.name}
                onBlur={(next) => { void handleRenameGroup(g.id, next) }}
                className="w-full text-body font-medium"
                placeholder="Group name"
                ariaLabel="Group name"
              />
            )}
            description={g.parentGroupId
              ? `in ${groups.find(p => p.id === g.parentGroupId)?.name ?? '?'}`
              : undefined}
            control={(
              <Button
                size="sm"
                variant="ghost"
                className="h-8 px-2 text-destructive hover:text-destructive"
                onClick={() => void handleRemoveGroup(g.id)}
              >
                Remove
              </Button>
            )}
          />
        ))}
        <SettingsRowBlock stacked className="gap-2">
          <div className="flex items-center gap-2">
            <SettingsTextInputBlock
              value={newGroupName}
              onChange={setNewGroupName}
              placeholder="New group name"
              ariaLabel="New group name"
              className="min-w-0 flex-1"
              onCommit={() => { void handleAddGroup() }}
            />
            {groups.length > 0 && (
              <select
                value={newGroupParent ?? ''}
                onChange={e => setNewGroupParent(e.target.value || null)}
                className={SETTINGS_CONTROL_CLASS_BLOCK}
                aria-label="Parent group"
              >
                <option value="">Root level</option>
                {groups.map(g => (
                  <option key={g.id} value={g.id}>{g.name}</option>
                ))}
              </select>
            )}
            <Button size="sm" variant="outline" className="h-8 shrink-0" onClick={() => void handleAddGroup()} disabled={!newGroupName.trim()}>
              Add
            </Button>
          </div>
        </SettingsRowBlock>
      </SettingsGroupBlock>

      <SettingsGroupBlock
        heading="Global preset tags"
        description="Tags defined here become one-click chips when tagging articles."
      >
        {presetTags.length > 0 && (
          <SettingsRowBlock stacked>
            <div className="flex flex-wrap gap-1.5">
              {presetTags.map(tag => (
                <span
                  key={tag}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-caption font-medium',
                    tagColorClassBlock(tag, 'solid'),
                  )}
                  style={tagColorStyleBlock(tag, 'solid', presetTagColors[tagLookupKeyBlock(tag)])}
                >
                  {tag}
                  <button
                    type="button"
                    onClick={() => void handleRemovePresetTag(tag)}
                    className="opacity-60 hover:opacity-100"
                    aria-label={`Remove ${tag}`}
                  >
                    <span className="text-xs">&times;</span>
                  </button>
                </span>
              ))}
            </div>
          </SettingsRowBlock>
        )}
        <SettingsRowBlock stacked className="gap-2">
          <div className="flex items-center gap-2">
            <SettingsTextInputBlock
              value={newTagDraft}
              onChange={setNewTagDraft}
              placeholder="Add tags (comma separated)"
              ariaLabel="Add preset tags"
              className="min-w-0 flex-1"
              onCommit={() => { void handleAddPresetTag() }}
            />
            <Button size="sm" variant="outline" className="h-8 shrink-0" onClick={() => void handleAddPresetTag()} disabled={!newTagDraft.trim()}>
              Add
            </Button>
          </div>
        </SettingsRowBlock>
      </SettingsGroupBlock>

      <SettingsGroupBlock heading="Retention">
        <SettingsRowBlock
          label="Article retention"
          description={<>Articles older than this are auto-purged. Articles with tags or <code>keep: true</code> are kept forever.</>}
          control={(
            <select
              value={retentionDays}
              onChange={e => {
                const days = Number(e.target.value)
                setRetentionDays(days)
                setRssRetentionDaysOrch(days)
              }}
              className={SETTINGS_CONTROL_CLASS_BLOCK}
              aria-label="Article retention"
            >
              {RETENTION_OPTIONS.map(d => (
                <option key={d} value={d}>{d} days</option>
              ))}
              {!RETENTION_OPTIONS.includes(retentionDays as typeof RETENTION_OPTIONS[number]) && (
                <option value={retentionDays}>{retentionDays} days</option>
              )}
            </select>
          )}
        />
      </SettingsGroupBlock>
    </>
  )
}
