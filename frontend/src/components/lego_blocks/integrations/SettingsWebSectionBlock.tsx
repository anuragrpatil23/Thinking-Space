import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { SETTINGS_CONTROL_CLASS_BLOCK, SettingsGroupBlock, SettingsRowBlock, SettingsSectionHeaderBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { addWebSiteOrch, addWebSiteGroupOrch, readWebSitePreferencesOrch, removeWebSiteOrch, removeWebSiteGroupOrch, updateWebSiteOrch, updateWebSiteGroupOrch } from '@/services/orchestrators/webSiteOrch'
import { type WebSitePreferencesBlock } from '@/services/lego_blocks/units/webSiteBlock'
import { SettingsTextInputBlock } from '@/components/lego_blocks/units/SettingsTextInputBlock'

/** Settings ▸ Web bookmarks. Moved out of SettingsOrch.tsx unchanged (2026-12-18). */
export function SettingsWebSectionBlock() {
  const [prefs, setPrefs] = useState<WebSitePreferencesBlock>({ bookmarks: [], groups: [] })
  const [newSiteUrl, setNewSiteUrl] = useState('')
  const [newSiteName, setNewSiteName] = useState('')
  const [newSiteGroupId, setNewSiteGroupId] = useState<string>('__none__')
  const [newGroupName, setNewGroupName] = useState('')
  const [newGroupParent, setNewGroupParent] = useState<string | null>(null)
  const [editingSiteId, setEditingSiteId] = useState<string | null>(null)
  const [editingSiteName, setEditingSiteName] = useState('')
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null)
  const [editingGroupName, setEditingGroupName] = useState('')

  useEffect(() => { void readWebSitePreferencesOrch().then(setPrefs) }, [])

  const handleAddSite = async () => {
    const url = newSiteUrl.trim()
    if (!url) return
    const groupId = newSiteGroupId === '__none__' ? null : newSiteGroupId
    const entry = await addWebSiteOrch(newSiteName.trim() || url, url, groupId)
    setPrefs(prev => ({ ...prev, bookmarks: [...prev.bookmarks, entry] }))
    setNewSiteUrl('')
    setNewSiteName('')
  }

  const handleRemoveSite = async (id: string) => {
    await removeWebSiteOrch(id)
    setPrefs(prev => ({ ...prev, bookmarks: prev.bookmarks.filter(b => b.id !== id) }))
  }

  const handleSaveSiteName = async (id: string) => {
    const name = editingSiteName.trim()
    if (!name) return
    await updateWebSiteOrch(id, { name })
    setPrefs(prev => ({ ...prev, bookmarks: prev.bookmarks.map(b => b.id === id ? { ...b, name } : b) }))
    setEditingSiteId(null)
  }

  const handleAddGroup = async () => {
    const name = newGroupName.trim()
    if (!name) return
    const group = await addWebSiteGroupOrch(name, newGroupParent)
    setPrefs(prev => ({ ...prev, groups: [...prev.groups, group] }))
    setNewGroupName('')
    setNewGroupParent(null)
  }

  const handleRemoveGroup = async (groupId: string) => {
    await removeWebSiteGroupOrch(groupId)
    setPrefs(prev => {
      const idsToRemove = new Set<string>()
      function collect(id: string) {
        idsToRemove.add(id)
        for (const g of prev.groups) if (g.parentGroupId === id) collect(g.id)
      }
      collect(groupId)
      return {
        groups: prev.groups.filter(g => !idsToRemove.has(g.id)),
        bookmarks: prev.bookmarks.map(b => b.groupId && idsToRemove.has(b.groupId) ? { ...b, groupId: null } : b),
      }
    })
  }

  const handleSaveGroupName = async (groupId: string) => {
    const name = editingGroupName.trim()
    if (!name) return
    await updateWebSiteGroupOrch(groupId, name)
    setPrefs(prev => ({ ...prev, groups: prev.groups.map(g => g.id === groupId ? { ...g, name } : g) }))
    setEditingGroupId(null)
  }

  return (
    <>
      <SettingsSectionHeaderBlock
        title="Web"
        description="Websites available in the Web tab, optionally organised into groups. Each entry gets its own isolated login session — add the same site twice for two accounts."
      />

      <SettingsGroupBlock heading="Groups" description="Groups work like folders for your sites.">
        {prefs.groups.length === 0 && <SettingsRowBlock label="No groups yet." />}
        {prefs.groups.map(group => (
          editingGroupId === group.id ? (
            <SettingsRowBlock key={group.id} stacked className="gap-2">
              <div className="flex items-center gap-2">
                <SettingsTextInputBlock
                  value={editingGroupName}
                  onChange={setEditingGroupName}
                  onCommit={() => handleSaveGroupName(group.id)}
                  ariaLabel="Group name"
                  className="min-w-0 flex-1"
                  autoFocus
                />
                <Button size="sm" variant="outline" className="h-8" onClick={() => handleSaveGroupName(group.id)}>Save</Button>
                <Button size="sm" variant="ghost" className="h-8" onClick={() => setEditingGroupId(null)}>Cancel</Button>
              </div>
            </SettingsRowBlock>
          ) : (
            <SettingsRowBlock
              key={group.id}
              label={<span className="block truncate">{group.name}</span>}
              description={group.parentGroupId
                ? `in ${prefs.groups.find(p => p.id === group.parentGroupId)?.name ?? '?'}`
                : undefined}
              control={(
                <>
                  <Button size="sm" variant="ghost" className="h-8" onClick={() => { setEditingGroupId(group.id); setEditingGroupName(group.name) }}>Rename</Button>
                  <Button size="sm" variant="ghost" className="h-8 text-destructive hover:text-destructive" onClick={() => handleRemoveGroup(group.id)}>Remove</Button>
                </>
              )}
            />
          )
        ))}
        <SettingsRowBlock stacked className="gap-2">
          <div className="flex items-center gap-2">
            <SettingsTextInputBlock
              value={newGroupName}
              onChange={setNewGroupName}
              onCommit={() => handleAddGroup()}
              placeholder="New group name"
              ariaLabel="New group name"
              className="min-w-0 flex-1"
            />
            {prefs.groups.length > 0 && (
              <select
                value={newGroupParent ?? ''}
                onChange={e => setNewGroupParent(e.target.value || null)}
                className={SETTINGS_CONTROL_CLASS_BLOCK}
                aria-label="Parent group"
              >
                <option value="">Root level</option>
                {prefs.groups.map(g => (
                  <option key={g.id} value={g.id}>{g.name}</option>
                ))}
              </select>
            )}
            <Button size="sm" variant="outline" className="h-8 shrink-0" onClick={handleAddGroup} disabled={!newGroupName.trim()}>Add</Button>
          </div>
        </SettingsRowBlock>
      </SettingsGroupBlock>

      <SettingsGroupBlock heading="Sites">
        {prefs.bookmarks.length === 0 && <SettingsRowBlock label="No sites yet." />}
        {prefs.bookmarks.map(bm => (
          editingSiteId === bm.id ? (
            <SettingsRowBlock key={bm.id} stacked className="gap-2">
              <div className="flex items-center gap-2">
                <SettingsTextInputBlock
                  value={editingSiteName}
                  onChange={setEditingSiteName}
                  onCommit={() => handleSaveSiteName(bm.id)}
                  ariaLabel="Site name"
                  className="min-w-0 flex-1"
                  autoFocus
                />
                <Button size="sm" variant="outline" className="h-8" onClick={() => handleSaveSiteName(bm.id)}>Save</Button>
                <Button size="sm" variant="ghost" className="h-8" onClick={() => setEditingSiteId(null)}>Cancel</Button>
              </div>
            </SettingsRowBlock>
          ) : (
            <SettingsRowBlock
              key={bm.id}
              label={<span className="block truncate">{bm.name}</span>}
              description={(
                <>
                  <span className="block truncate">{bm.url}</span>
                  {bm.groupId && (
                    <span className="block text-muted-foreground/60">
                      {prefs.groups.find(g => g.id === bm.groupId)?.name ?? ''}
                    </span>
                  )}
                </>
              )}
              control={(
                <>
                  <Button size="sm" variant="ghost" className="h-8" onClick={() => { setEditingSiteId(bm.id); setEditingSiteName(bm.name) }}>Rename</Button>
                  <Button size="sm" variant="ghost" className="h-8 text-destructive hover:text-destructive" onClick={() => handleRemoveSite(bm.id)}>Remove</Button>
                </>
              )}
            />
          )
        ))}
        <SettingsRowBlock stacked className="gap-2">
          <div className="grid gap-2 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
            <SettingsTextInputBlock
              value={newSiteUrl}
              onChange={setNewSiteUrl}
              onCommit={() => handleAddSite()}
              placeholder="https://github.com"
              ariaLabel="New site URL"
              inputMode="url"
              className="w-full"
            />
            <SettingsTextInputBlock
              value={newSiteName}
              onChange={setNewSiteName}
              onCommit={() => handleAddSite()}
              placeholder="Name (optional)"
              ariaLabel="New site name"
              className="w-full"
            />
            <Button size="sm" className="h-8" onClick={handleAddSite} disabled={!newSiteUrl.trim()}>
              Add Site
            </Button>
            {prefs.groups.length > 0 && (
              <select
                value={newSiteGroupId}
                onChange={e => setNewSiteGroupId(e.target.value)}
                className={cn(SETTINGS_CONTROL_CLASS_BLOCK, 'w-full')}
                aria-label="Group for new site"
              >
                <option value="__none__">No group</option>
                {prefs.groups.map(g => (
                  <option key={g.id} value={g.id}>{g.name}</option>
                ))}
              </select>
            )}
          </div>
        </SettingsRowBlock>
      </SettingsGroupBlock>
    </>
  )
}
