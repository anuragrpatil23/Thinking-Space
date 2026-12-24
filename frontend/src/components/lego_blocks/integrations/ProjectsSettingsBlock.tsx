import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useConfirmDialogBlock } from '@/components/lego_blocks/hooks/useConfirmDialogBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { DialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'
import { TextAreaFieldBlock, TextFieldBlock } from '@/components/lego_blocks/units/ui/FieldsBlock'
import { SETTINGS_PANE_WIDTH_BLOCK, SettingsGroupBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { SettingsAddRowBlock, SettingsDotBlock, SettingsOpenRowBlock } from '@/components/lego_blocks/units/SettingsRowPartsBlock'
import { getProjectColor } from '@/components/lego_blocks/units/aiActivityColorsBlock'
import { showTabNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import { cn } from '@/lib/utils'
import { FIELD_FRAME_CLASS_BLOCK, InputBlock, NativeSelectBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'
import { InlineEditorBlock, preloadInlineEditorBlock, type InlineEditorBlockHandle } from '@/components/lego_blocks/units/ui/InlineEditorBlock'
import { useProjectsBlock } from '@/components/lego_blocks/hooks/shared/useProjectsBlock'
import {
  addProjectBlock,
  readProjectsStateBlock,
  removeProjectBlock,
  updateProjectBlock,
} from '@/services/lego_blocks/integrations/projectsStorageBlock'
import {
  PROJECT_KINDS_BLOCK,
  PROJECT_KIND_META_BLOCK,
  normalizeProjectKindBlock,
  type ProjectKindBlock,
} from '@/services/lego_blocks/units/projectKindBlock'
import { loadProjectRegistryBlock } from '@/services/lego_blocks/integrations/projectRegistryLoaderBlock'
import {
  isValidProjectKeyBlock,
  suggestProjectKeyBlock,
  type ProjectBlock,
} from '@/services/lego_blocks/units/projectBlock'
import { ErrorStateBlock, StateLineBlock } from '@/components/lego_blocks/units/ui/StateBlock'

const CLOBBER_GUARD_MESSAGE =
  'Could not read projects.json — it may have been written by a newer version on another device. ' +
  'Nothing was changed. Open the app on that device, or fix the file, then retry.'

const UNGROUPED_LABEL = 'Ungrouped'

interface ProjectDraft {
  name: string
  key: string
  mission: string
  description: string
  /** One entry per line — the plainest editor for a list that is usually 1-3
   *  entries and is occasionally pasted in from a terminal. */
  rootsText: string
  aliasesText: string
  group: string
  color: string
  kind: ProjectKindBlock
}

function linesToTextBlock(values: string[]): string {
  return values.join('\n')
}

function textToLinesBlock(text: string): string[] {
  return text.split('\n').map(line => line.trim()).filter(Boolean)
}

function toDraft(project: ProjectBlock): ProjectDraft {
  return {
    name: project.name,
    key: project.key,
    mission: project.mission,
    description: project.description,
    rootsText: linesToTextBlock(project.roots),
    aliasesText: linesToTextBlock(project.aliases),
    group: project.group,
    color: project.color,
    kind: project.kind,
  }
}

function draftDiffersBlock(project: ProjectBlock, draft: ProjectDraft): boolean {
  return (
    draft.name !== project.name ||
    draft.key !== project.key ||
    draft.mission !== project.mission ||
    draft.description !== project.description ||
    draft.rootsText !== linesToTextBlock(project.roots) ||
    draft.aliasesText !== linesToTextBlock(project.aliases) ||
    draft.group !== project.group ||
    draft.color !== project.color ||
    draft.kind !== project.kind
  )
}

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

const FIELD_CLASS = cn(FIELD_FRAME_CLASS_BLOCK, 'h-9 px-2')
const AREA_CLASS = cn(FIELD_FRAME_CLASS_BLOCK, 'px-2 py-2')
const MONO_AREA_CLASS = cn(FIELD_FRAME_CLASS_BLOCK, 'px-2 py-2 font-mono text-label leading-4')
const HINT_CLASS = 'text-caption text-muted-foreground'
const LABEL_CLASS = 'text-caption font-medium text-muted-foreground'

/** A one-line box on this page, with its label when it has one. */
function ProjectTextFieldBlock({ label, value, onChange, placeholder, mono, ariaLabel }: {
  label?: string
  value: string
  onChange: (next: string) => void
  placeholder?: string
  mono?: boolean
  ariaLabel?: string
}) {
  const labelId = useId()
  const editorRef = useRef<InlineEditorBlockHandle | null>(null)
  useEffect(() => { preloadInlineEditorBlock() }, [])
  return (
    <>
      {label && (
        <label id={labelId} onClick={() => editorRef.current?.focus()} className={LABEL_CLASS}>{label}</label>
      )}
      <div
        onMouseDown={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); editorRef.current?.focus() } }}
        className={cn(FIELD_CLASS, 'flex items-center', mono && 'font-mono text-label leading-4')}
      >
        <InlineEditorBlock
          ref={editorRef}
          className="min-w-0 flex-1 overflow-hidden"
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          markdown={false}
          ariaLabel={label ? undefined : ariaLabel}
          ariaLabelledBy={label ? labelId : undefined}
        />
      </div>
    </>
  )
}

/** A multi-line box on this page: Enter is a new line, as in the textarea it
 *  replaced. `mono` for lists of folders or names (no markdown dimming). */
function ProjectTextAreaBlock({ label, value, onChange, placeholder, rows, mono, ariaLabel }: {
  label?: string
  value: string
  onChange: (next: string) => void
  placeholder?: string
  rows: number
  mono?: boolean
  ariaLabel?: string
}) {
  const labelId = useId()
  const editorRef = useRef<InlineEditorBlockHandle | null>(null)
  useEffect(() => { preloadInlineEditorBlock() }, [])
  return (
    <>
      {label && (
        <label id={labelId} onClick={() => editorRef.current?.focus()} className={LABEL_CLASS}>{label}</label>
      )}
      <div
        onMouseDown={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); editorRef.current?.focus() } }}
        className={mono ? MONO_AREA_CLASS : AREA_CLASS}
      >
        <InlineEditorBlock
          ref={editorRef}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          multiline
          submitOn="mod-enter"
          markdown={!mono}
          ariaLabel={label ? undefined : ariaLabel}
          ariaLabelledBy={label ? labelId : undefined}
          style={{ minHeight: `${rows * 1.625}em` }}
        />
      </div>
    </>
  )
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
  const [drafts, setDrafts] = useState<Record<string, ProjectDraft>>({})
  const [openId, setOpenId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const { confirm, confirmDialog } = useConfirmDialogBlock()
  const [error, setError] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [newName, setNewName] = useState('')
  const [newMission, setNewMission] = useState('')

  // Sync draft buffers when the persisted list changes (covers external edits +
  // post-save echoes from the change event).
  useEffect(() => {
    setDrafts(prev => {
      const next: Record<string, ProjectDraft> = {}
      for (const project of projects) {
        next[project.uuid] = prev[project.uuid] ?? toDraft(project)
      }
      return next
    })
  }, [projects])

  const grouped = useMemo(() => groupProjectsBlock(projects), [projects])

  const isDirtyBlock = (project: ProjectBlock) => {
    const draft = drafts[project.uuid]
    return draft ? draftDiffersBlock(project, draft) : false
  }

  const updateDraft = (id: string, patch: Partial<ProjectDraft>) => {
    setDrafts(prev => ({ ...prev, [id]: { ...prev[id], ...patch } }))
    setError(null)
  }

  const onSave = async (project: ProjectBlock) => {
    const draft = drafts[project.uuid]
    if (!draft) return
    setBusy(true)
    setError(null)
    try {
      const saved = await updateProjectBlock(project.uuid, {
        name: draft.name,
        // Ignored by the storage layer once set — sent so a project that has
        // never had one can be given its address here.
        key: draft.key,
        mission: draft.mission,
        description: draft.description,
        roots: textToLinesBlock(draft.rootsText),
        aliases: textToLinesBlock(draft.aliasesText),
        group: draft.group,
        color: draft.color,
        kind: draft.kind,
      })
      // null means the storage layer refused to write rather than clobber an
      // unreadable file. Silence here would look like a successful save.
      if (!saved) {
        setError(CLOBBER_GUARD_MESSAGE)
        return
      }
      // Re-warm the registry caches so a renamed project is labelled correctly
      // the next time an activity view renders, without an app restart.
      await loadProjectRegistryBlock()
      setOpenId(null)
      showTabNoticeBlock({ text: `Saved ${draft.name.trim() || project.name}.` })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save project.')
    } finally {
      setBusy(false)
    }
  }

  const onRemove = async (project: ProjectBlock) => {
    const confirmed = await confirm({
      title: `Delete the project “${project.name}”?`,
      description: 'Canvases bound to it will fall back to the first project.',
      confirmLabel: 'Delete project',
      destructive: true,
    })
    if (!confirmed) return
    setBusy(true)
    setError(null)
    try {
      await removeProjectBlock(project.uuid)
      await loadProjectRegistryBlock()
      setOpenId(null)
      showTabNoticeBlock({ text: `Deleted ${project.name}.` })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete project.')
    } finally {
      setBusy(false)
    }
  }

  const onAdd = async () => {
    const name = newName.trim()
    if (!name) {
      setError('Give it a name.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const added = await addProjectBlock({
        name,
        mission: newMission,
        key: suggestProjectKeyBlock(name),
      })
      if (!added) {
        setError(CLOBBER_GUARD_MESSAGE)
        return
      }
      setNewName('')
      setNewMission('')
      setAdding(false)
      // Open the new project straight away: it has no folders yet, and a project
      // with no folders matches no session, so the next step is never optional.
      setOpenId(added.uuid)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add project.')
    } finally {
      setBusy(false)
    }
  }

  const renderEditor = (project: ProjectBlock, draft: ProjectDraft) => (
    <div className="space-y-3">
      <div className="space-y-1">
        <ProjectTextFieldBlock
          label="Name"
          value={draft.name}
          onChange={next => updateDraft(project.uuid, { name: next })}
          placeholder="Project name"
        />
      </div>
      <div className="space-y-1">
        <ProjectTextAreaBlock
          label="Mission"
          value={draft.mission}
          onChange={next => updateDraft(project.uuid, { mission: next })}
          placeholder="What it is for, in a line or two."
          rows={2}
        />
      </div>
      <div className="space-y-1">
        <ProjectTextAreaBlock
          label="Description"
          value={draft.description}
          onChange={next => updateDraft(project.uuid, { description: next })}
          placeholder="What it covers, and what someone (or an agent) should know before working in it."
          rows={3}
        />
      </div>
      <div className="space-y-1">
        <ProjectTextAreaBlock
          label="Folders"
          value={draft.rootsText}
          onChange={next => updateDraft(project.uuid, { rootsText: next })}
          placeholder={'projects/garden\n/Users/you/code/some-repo'}
          rows={3} mono
        />
        <p className={HINT_CLASS}>
          One per line. A session that worked in one of these belongs to this project. For a folder
          outside your Thinking Space, write its whole path.
        </p>
      </div>
      <div className="space-y-1">
        <ProjectTextAreaBlock
          label="Also known as"
          value={draft.aliasesText}
          onChange={next => updateDraft(project.uuid, { aliasesText: next })}
          placeholder={'Thinking-Space\nfrontend'}
          rows={2} mono
        />
        <p className={HINT_CLASS}>
          One per line. Only for sessions that no folder above can match.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="space-y-1">
          <label className={LABEL_CLASS}>Kind of work</label>
          <NativeSelectBlock
            controlSize="lg"
            value={draft.kind}
            onChange={e =>
              updateDraft(project.uuid, {
                kind: normalizeProjectKindBlock(e.target.value),
              })
            }
            aria-label={`Kind of work for ${project.name}`}
            className="w-full"
          >
            <option value="">Not chosen</option>
            {PROJECT_KINDS_BLOCK.map(kind => (
              <option key={kind} value={kind}>
                {PROJECT_KIND_META_BLOCK[kind].label}
              </option>
            ))}
          </NativeSelectBlock>
          <p className={HINT_CLASS}>
            {draft.kind
              ? PROJECT_KIND_META_BLOCK[draft.kind].hint
              : 'Colours its days when Activity shows the kind of work.'}
          </p>
        </div>
        <div className="space-y-1">
          <ProjectTextFieldBlock
            label="Group"
            value={draft.group}
            onChange={next => updateDraft(project.uuid, { group: next })}
            placeholder="Optional heading"
          />
        </div>
        <div className="space-y-1">
          <label className={LABEL_CLASS}>Colour</label>
          <div className="flex items-center gap-2">
            <InputBlock
              type="color"
              value={/^#[0-9a-fA-F]{6}$/.test(draft.color) ? draft.color : '#888888'}
              onChange={e => updateDraft(project.uuid, { color: e.target.value })}
              aria-label={`Color for ${project.name}`}
            />
            <ProjectTextFieldBlock
              value={draft.color}
              onChange={next => updateDraft(project.uuid, { color: next })}
              placeholder="auto"
              mono
              ariaLabel={`Color value for ${project.name}`}
            />
          </div>
          <p className={HINT_CLASS}>Empty picks one.</p>
        </div>
        <div className="space-y-1">
          <label className={LABEL_CLASS}>Id</label>
          {project.key ? (
            <p className="flex h-9 items-center rounded-control bg-muted/60 px-2 font-mono text-label text-muted-foreground">
              {project.key}
            </p>
          ) : (
            <ProjectTextFieldBlock
              value={draft.key}
              onChange={next => updateDraft(project.uuid, { key: next })}
              placeholder="Garden"
              mono
              ariaLabel="Id"
            />
          )}
          <p className={HINT_CLASS}>
            {project.key
              ? 'Fixed: its records are filed under this name.'
              : 'Its records are filed under this name. Set once, then fixed.'}
          </p>
          {!project.key && draft.key.trim() !== '' && !isValidProjectKeyBlock(draft.key.trim()) && (
            <p className="text-caption text-destructive">No slashes, and no leading or trailing spaces.</p>
          )}
        </div>
      </div>
      {error && <p className="text-label text-destructive">{error}</p>}
    </div>
  )

  const open = projects.find(project => project.uuid === openId)
  const openDraft = open ? drafts[open.uuid] ?? toDraft(open) : null
  const closeSheet = () => { setOpenId(null); setError(null) }
  const folderCount = (project: ProjectBlock) => project.roots.length === 0
    // A project with none matches no session, and that is the thing worth spotting.
    ? 'No folders, so no session finds it'
    : `${project.roots.length} ${project.roots.length === 1 ? 'folder' : 'folders'}`
  if (unreadable) return <div className={SETTINGS_PANE_WIDTH_BLOCK}><ErrorStateBlock title="Your projects could not be read" description={unreadable} onRetry={() => { void refresh() }} /></div>
  return (
    <>
      {confirmDialog}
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
              onOpen={() => { setError(null); setOpenId(project.uuid) }}
            />
          ))}
          {at === all.length - 1 && <SettingsAddRowBlock label="New project" disabled={busy} onAdd={() => { setError(null); setAdding(true) }} />}
        </SettingsGroupBlock>
      ))}

      {open && openDraft && (
        <DialogBlock
          title={open.name}
          width={620}
          busy={busy}
          onClose={closeSheet}
          footer={(
            <>
              <Button type="button" variant="outline" destructive className="mr-auto" onClick={() => { void onRemove(open) }} disabled={busy}>Delete project</Button>
              <Button type="button" variant="outline" onClick={() => { updateDraft(open.uuid, toDraft(open)); closeSheet() }} disabled={busy}>Cancel</Button>
              <Button type="button" onClick={() => { void onSave(open) }} disabled={!busy && !isDirtyBlock(open)} busy={busy}>Save</Button>
            </>
          )}
        >
          {renderEditor(open, openDraft)}
        </DialogBlock>
      )}

      {adding && (
        <DialogBlock
          title="New project"
          description="Next, you give it the folders you work in, so its sessions find it."
          busy={busy}
          onClose={() => setAdding(false)}
          onSubmit={() => { void onAdd() }}
          footer={(
            <>
              <Button type="button" variant="outline" onClick={() => setAdding(false)} disabled={busy}>Cancel</Button>
              <Button type="submit" disabled={!busy && !newName.trim()} busy={busy}>Add project</Button>
            </>
          )}
        >
          <TextFieldBlock label="Name" value={newName} onChange={setNewName} autoFocus error={error ?? undefined} />
          <TextAreaFieldBlock label="What it is for" value={newMission} onChange={setNewMission} rows={2} placeholder="You can leave this for later." />
        </DialogBlock>
      )}
    </>
  )
}
