import { useEffect, useMemo, useState } from 'react'
import NewProjectSheetBlock from '@/components/lego_blocks/units/NewProjectSheetBlock'
import ProjectSheetBlock from '@/components/lego_blocks/units/ProjectSheetBlock'
import { SETTINGS_PANE_WIDTH_BLOCK, SettingsGroupBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { SettingsAddRowBlock, SettingsDotBlock, SettingsOpenRowBlock } from '@/components/lego_blocks/units/SettingsRowPartsBlock'
import { getProjectColor } from '@/components/lego_blocks/units/aiActivityColorsBlock'
import { useProjectsBlock } from '@/components/lego_blocks/hooks/shared/useProjectsBlock'
import { readProjectsStateBlock } from '@/services/lego_blocks/integrations/projectsStorageBlock'
import { PROJECT_KIND_META_BLOCK } from '@/services/lego_blocks/units/projectKindBlock'
import type { ProjectBlock } from '@/services/lego_blocks/units/projectBlock'
import { projectDraftBlock, projectDraftDiffersBlock, type ProjectDraftBlock } from '@/services/lego_blocks/units/projectDraftBlock'
import { ErrorStateBlock, StateLineBlock } from '@/components/lego_blocks/units/ui/StateBlock'

const UNGROUPED_LABEL = 'Ungrouped'

/** Stable group order: the order groups first appear in the list, with
 *  ungrouped projects last so an unfiled project is never buried mid-page. */
function groupProjectsBlock(projects: ProjectBlock[]): Array<[string, ProjectBlock[]]> {
  const groups = new Map<string, ProjectBlock[]>()
  for (const project of projects) {
    const label = project.group.trim() || UNGROUPED_LABEL
    const bucket = groups.get(label)
    if (bucket) bucket.push(project)
    else groups.set(label, [project])
  }
  const ungrouped = groups.get(UNGROUPED_LABEL)
  groups.delete(UNGROUPED_LABEL)
  const out = [...groups.entries()]
  if (ungrouped) out.push([UNGROUPED_LABEL, ungrouped])
  return out
}

/**
 * ProjectsSettingsBlock — Projects sub-page rendered inside the existing
 * SettingsOrch, and the single place a project is defined.
 *
 * Source of truth: `.thinking-space/projects.json` via projectsStorageBlock.
 * On every write the storage block dispatches a window event that all
 * `useProjectsBlock` consumers (this page + canvas anchors + pickers) listen
 * to, so edits propagate live.
 *
 * One row per project; a row opens its sheet. A real vault has ~20 projects, and
 * twenty open forms made the page a wall no one could scan. Closing a sheet keeps
 * what was typed (the row says "Not saved yet"); Cancel lets it go.
 */
export default function ProjectsSettingsBlock() {
  const { projects, loading, refresh } = useProjectsBlock()
  // None to show: is there none, or could the list not be read?
  const [unreadable, setUnreadable] = useState<string | null>(null)
  useEffect(() => {
    if (!loading) void readProjectsStateBlock().then(state => setUnreadable(state.status === 'unreadable' ? state.reason ?? 'It was written by a newer version of the app. Nothing in it was changed.' : null))
  }, [loading, projects])
  const [drafts, setDrafts] = useState<Record<string, ProjectDraftBlock>>({})
  const [openId, setOpenId] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)

  // Sync draft buffers when the persisted list changes (covers external edits +
  // post-save echoes from the change event).
  useEffect(() => {
    setDrafts(prev => {
      const next: Record<string, ProjectDraftBlock> = {}
      for (const project of projects) {
        next[project.uuid] = prev[project.uuid] ?? projectDraftBlock(project)
      }
      return next
    })
  }, [projects])

  const grouped = useMemo(() => groupProjectsBlock(projects), [projects])

  const isDirtyBlock = (project: ProjectBlock) => {
    const draft = drafts[project.uuid]
    return draft ? projectDraftDiffersBlock(project, draft) : false
  }

  const updateDraft = (id: string, patch: Partial<ProjectDraftBlock>) => {
    setDrafts(prev => ({ ...prev, [id]: { ...prev[id], ...patch } }))
  }

  const open = projects.find(project => project.uuid === openId)
  const folderCount = (project: ProjectBlock) => project.roots.length === 0
    // A project with none matches no session, and that is the thing worth spotting.
    ? 'No folders, so no session finds it'
    : `${project.roots.length} ${project.roots.length === 1 ? 'folder' : 'folders'}`
  if (unreadable) return <div className={SETTINGS_PANE_WIDTH_BLOCK}><ErrorStateBlock title="Your projects could not be read" description={unreadable} onRetry={() => { void refresh() }} /></div>
  return (
    <>
      {(grouped.length === 0 ? [[UNGROUPED_LABEL, []] as [string, ProjectBlock[]]] : grouped).map(([label, members], at, all) => (
        <SettingsGroupBlock key={label} heading={all.length === 1 && label === UNGROUPED_LABEL ? 'Your projects' : label}>
          {loading && members.length === 0 && <StateLineBlock kind="waiting">Reading your projects…</StateLineBlock>}
          {members.map(project => (
            <SettingsOpenRowBlock
              key={project.uuid}
              leading={<SettingsDotBlock color={project.color || getProjectColor(project.key || project.name).stroke} />}
              label={project.name}
              description={[project.kind ? PROJECT_KIND_META_BLOCK[project.kind].label : null, folderCount(project)].filter(Boolean).join(' · ')}
              value={isDirtyBlock(project) ? 'Not saved yet' : undefined}
              onOpen={() => setOpenId(project.uuid)}
            />
          ))}
          {at === all.length - 1 && <SettingsAddRowBlock label="New project" onAdd={() => setAdding(true)} />}
        </SettingsGroupBlock>
      ))}

      {open && (
        <ProjectSheetBlock
          key={open.uuid}
          project={open}
          draft={drafts[open.uuid] ?? projectDraftBlock(open)}
          onChange={patch => updateDraft(open.uuid, patch)}
          onClose={() => setOpenId(null)}
        />
      )}
      {/* A new project opens straight away: it has no folders yet, and one with none matches no session. */}
      <NewProjectSheetBlock open={adding} onClose={() => setAdding(false)} onAdded={uuid => { setAdding(false); setOpenId(uuid) }} />
    </>
  )
}
