import type { useDocumentAttentionBlock } from '@/components/lego_blocks/hooks/shared/useDocumentAttentionBlock'
import type { DocumentEditingBlock } from '@/components/lego_blocks/hooks/shared/useDocumentEditingBlock'
import { ExcalidrawDocumentBlock } from '@/components/lego_blocks/integrations/ExcalidrawDocumentLoaderBlock'
import ExcalidrawImmersiveEditBlock from '@/components/lego_blocks/integrations/ExcalidrawImmersiveEditBlock'
import { DocumentProblemBlock } from '@/components/lego_blocks/units/DocumentStateBlock'

/** An open drawing: looked at, edited in its place, or edited with the whole window. */
export default function DrawingDocumentBodyBlock({ path, filename, content, editing, handleCanvasViewportSampler, openLinkedPath, toolsHost, isElectronSurface, isIosSurface }: {
  path: string
  filename: string
  content: string
  editing: DocumentEditingBlock
  handleCanvasViewportSampler: ReturnType<typeof useDocumentAttentionBlock>['handleCanvasViewportSampler']
  openLinkedPath: ((path: string) => void) | undefined
  /** The header's place for the drawing's tools. */
  toolsHost: HTMLElement | null
  isElectronSurface: boolean
  isIosSurface: boolean
}) {
  const { file, drawing } = editing
  if (!editing.isEditing) {
    return <ExcalidrawDocumentBlock content={content} filePath={path} onOpenPath={openLinkedPath} onViewportSamplerChange={handleCanvasViewportSampler} toolsHost={toolsHost} className="flex-1 min-h-0" />
  }
  // `draft` holds a drawing only when one was put there, such as an unsaved one restored.
  const editedContent = file.draft || content
  if (editing.excalidrawImmersive) {
    return (
      <ExcalidrawImmersiveEditBlock
        annotationRecoveryBlock={drawing.recovery}
        excalidrawEditorContent={editedContent}
        filename={filename}
        finishEditing={editing.finishEditing}
        handleCanvasViewportSampler={handleCanvasViewportSampler}
        handleExcalidrawApiChange={drawing.handleApiChange}
        handleExcalidrawSceneChange={drawing.handleSceneChange}
        isElectronSurface={isElectronSurface}
        isIosSurface={isIosSurface}
        lastSavedAt={file.lastSavedAt}
        openLinkedPath={openLinkedPath}
        path={path}
        saveStatus={editing.saveStatus}
        saving={file.saving}
        setExcalidrawImmersive={editing.setExcalidrawImmersive}
      />
    )
  }
  return (
    <div className="space-y-4">
      <ExcalidrawDocumentBlock
        content={editedContent}
        editable
        onSceneChange={drawing.handleSceneChange}
        onApiChange={drawing.handleApiChange}
        filePath={path}
        onOpenPath={openLinkedPath}
        onViewportSamplerChange={handleCanvasViewportSampler}
        className="h-[52vh] sm:h-[60vh] lg:h-[72vh]"
      />
      {drawing.recovery}
      <DocumentProblemBlock message={file.saveError} onLoadLatest={file.conflict ? editing.useLatestConflictVersion : undefined} />
    </div>
  )
}
