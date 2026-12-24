import { Suspense, lazy, type ComponentType } from 'react'

import type { useCanvasTilesBlock } from '@/components/lego_blocks/hooks/shared/useCanvasTilesBlock'
import CanvasSaveToVaultDialogBlock from '@/components/lego_blocks/integrations/CanvasSaveToVaultDialogBlock'
import CanvasWebWidgetPickerBlock from '@/components/lego_blocks/integrations/CanvasWebWidgetPickerBlock'
import CanvasContextMenuBlock from '@/components/lego_blocks/units/CanvasContextMenuBlock'
import CanvasSearchBarBlock from '@/components/lego_blocks/units/CanvasSearchBarBlock'
import { savePostItToVaultOrch } from '@/services/orchestrators/postItVaultSaveOrch'

const AddWidgetDialogBlock = lazy(() => import('@/components/lego_blocks/integrations/AddWidgetDialogBlock'))

/**
 * Something else a post-it can become (an extension's: the canvas does not know
 * what). Its sheet gets the note's text and hands back what the note says
 * afterwards; '' removes the post-it.
 */
export interface CanvasNoteSheet {
  key: string
  label: string
  icon: ComponentType<{ size?: string | number }>
  Sheet: ComponentType<{ text: string; createdAt?: number; onChangeText: (next: string) => void; onClose: () => void }>
}

/** What is open over a canvas: one at a time. `worldX` and `worldY` are where on the board it was asked for. */
export type CanvasPopover =
  | { kind: 'menu'; at: { x: number; y: number }; worldX: number; worldY: number }
  | { kind: 'search'; at: { x: number; y: number }; worldX: number; worldY: number }
  | { kind: 'add-widget'; worldX: number; worldY: number }
  | { kind: 'widget-picker'; worldX: number; worldY: number }
  | { kind: 'save-to-vault'; tileId: string }
  | { kind: 'note-sheet'; key: string; tileId: string }
  | null

/** The canvas's menu and what it leads to, and the dialogs of a post-it. */
export default function CanvasPopoversBlock({ popover, setPopover, board, noteSheets }: {
  popover: CanvasPopover
  setPopover: (next: CanvasPopover) => void
  board: ReturnType<typeof useCanvasTilesBlock>
  noteSheets: CanvasNoteSheet[]
}) {
  const { tiles, spawnPostIt, spawnNote, spawnWebWidget, spawnWidget, updateTileText, convertPostItToNote, removeTile } = board

  const handlePickNote = (filePath: string) => {
    if (popover?.kind !== 'search') return
    spawnNote(filePath, popover.worldX, popover.worldY)
    setPopover(null)
  }

  const saveTile = popover?.kind === 'save-to-vault' ? tiles.find(t => t.id === popover.tileId) : undefined
  const sheetTile = popover?.kind === 'note-sheet' ? tiles.find(t => t.id === popover.tileId) : undefined
  const NoteSheet = popover?.kind === 'note-sheet' ? noteSheets.find(sheet => sheet.key === popover.key)?.Sheet : undefined
  const handleSaveToVault = async (folderPath: string, filename: string) => {
    if (!saveTile || saveTile.type !== 'post-it') return
    // Throws on failure; the dialog shows the error and the post-it is untouched.
    const { filePath } = await savePostItToVaultOrch({ text: saveTile.text, folderPath, filename })
    convertPostItToNote(saveTile.id, filePath)
    setPopover(null)
  }

  const handlePickWidget = (spec: {
    siteId: string
    region: { x: number; y: number; w: number; h: number }
    pageWidth: number
  }) => {
    if (popover?.kind !== 'widget-picker') return
    spawnWebWidget(spec, popover.worldX, popover.worldY)
    setPopover(null)
  }

  return (
    <>
      {popover?.kind === 'menu' && (
        <CanvasContextMenuBlock
          position={popover.at}
          onAddPostIt={() => { spawnPostIt(popover.worldX, popover.worldY); setPopover(null) }}
          onAddNote={() =>
            setPopover({
              kind: 'search',
              at: popover.at,
              worldX: popover.worldX,
              worldY: popover.worldY,
            })
          }
          onAddWidget={() =>
            setPopover({
              kind: 'add-widget',
              worldX: popover.worldX,
              worldY: popover.worldY,
            })
          }
          onClose={() => setPopover(null)}
        />
      )}
      {popover?.kind === 'search' && (
        <CanvasSearchBarBlock
          position={popover.at}
          onClose={() => setPopover(null)}
          onPick={handlePickNote}
        />
      )}
      {NoteSheet && sheetTile?.type === 'post-it' && (
        <Suspense fallback={null}>
          <NoteSheet
            text={sheetTile.text}
            createdAt={sheetTile.createdAt}
            onChangeText={(next) => { if (next.trim()) updateTileText(sheetTile.id, next); else removeTile(sheetTile.id) }}
            onClose={() => setPopover(null)}
          />
        </Suspense>
      )}

      {saveTile?.type === 'post-it' && (
        <CanvasSaveToVaultDialogBlock
          text={saveTile.text}
          onSave={handleSaveToVault}
          onClose={() => setPopover(null)}
        />
      )}
      {popover?.kind === 'add-widget' && (
        <Suspense fallback={null}>
          <AddWidgetDialogBlock
            onPick={(widget) => { spawnWidget(widget, popover.worldX, popover.worldY); setPopover(null) }}
            onPickWebsite={() => setPopover({ ...popover, kind: 'widget-picker' })}
            onClose={() => setPopover(null)}
          />
        </Suspense>
      )}
      {popover?.kind === 'widget-picker' && (
        <CanvasWebWidgetPickerBlock
          onPick={handlePickWidget}
          onClose={() => setPopover(null)}
        />
      )}
    </>
  )
}
