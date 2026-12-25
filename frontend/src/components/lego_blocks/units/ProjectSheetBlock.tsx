import { useState } from 'react'
import { useConfirmDialogBlock } from '@/components/lego_blocks/hooks/useConfirmDialogBlock'
import ProjectFormBlock from '@/components/lego_blocks/units/ProjectFormBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { DialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'
import { loadProjectRegistryBlock } from '@/services/lego_blocks/integrations/projectRegistryLoaderBlock'
import { PROJECTS_NOT_WRITTEN_BLOCK, removeProjectBlock, updateProjectBlock } from '@/services/lego_blocks/integrations/projectsStorageBlock'
import type { ProjectBlock } from '@/services/lego_blocks/units/projectBlock'
import { projectDraftDiffersBlock, projectFromDraftBlock, type ProjectDraftBlock } from '@/services/lego_blocks/units/projectDraftBlock'
import { showTabNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'

/** One project, open: what is said about it, saved or deleted here. The page keeps the draft, so closing loses nothing typed. */
export default function ProjectSheetBlock({ project, draft, onChange, onLetGo, onClose }: {
  project: ProjectBlock
  draft: ProjectDraftBlock
  onChange: (patch: Partial<ProjectDraftBlock>) => void
  /** What was typed is saved or not wanted. */
  onLetGo: () => void
  onClose: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { confirm, confirmDialog } = useConfirmDialogBlock()

  const onSave = async () => {
    setBusy(true)
    setError(null)
    try {
      // The storage layer ignores the id once one is set: it is sent so that a
      // project that has never had one can be given its address here.
      const saved = await updateProjectBlock(project.uuid, projectFromDraftBlock(draft))
      // null means the storage layer refused to write rather than clobber an
      // unreadable file. Silence here would look like a successful save.
      if (!saved) {
        setError(PROJECTS_NOT_WRITTEN_BLOCK)
        return
      }
      // Re-warm the registry caches so a renamed project is labelled correctly
      // the next time an activity view renders, without an app restart.
      await loadProjectRegistryBlock()
      onLetGo()
      onClose()
      showTabNoticeBlock({ text: `Saved ${draft.name.trim() || project.name}.` })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save project.')
    } finally {
      setBusy(false)
    }
  }

  const onRemove = async () => {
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
      onClose()
      showTabNoticeBlock({ text: `Deleted ${project.name}.` })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete project.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {confirmDialog}
      <DialogBlock
        title={project.name}
        width={620}
        busy={busy}
        onClose={onClose}
        footer={(
          <>
            <Button type="button" variant="outline" destructive className="mr-auto" onClick={() => { void onRemove() }} disabled={busy}>Delete project</Button>
            <Button type="button" variant="outline" onClick={() => { onLetGo(); onClose() }} disabled={busy}>Cancel</Button>
            <Button type="button" onClick={() => { void onSave() }} disabled={!busy && !projectDraftDiffersBlock(project, draft)} busy={busy}>Save</Button>
          </>
        )}
      >
        <ProjectFormBlock project={project} draft={draft} onChange={patch => { onChange(patch); setError(null) }} error={error} />
      </DialogBlock>
    </>
  )
}
