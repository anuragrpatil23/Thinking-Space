import { memo, useCallback, useEffect, useMemo, useState } from 'react'
import { InlineEditorBlock, preloadInlineEditorBlock } from '@/components/lego_blocks/units/ui/InlineEditorBlock'
import { FileText, FolderOpen, Save, X } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { DocumentFailedBlock, DocumentProblemBlock } from '@/components/lego_blocks/units/DocumentStateBlock'
import { EmptyStateBlock, LoadingStateBlock, StateLineBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { DocumentExplorerButtonBlock } from '@/components/lego_blocks/units/DocumentExplorerButtonBlock'
import { cn } from '@/lib/utils'
import { useUILayoutBlock } from '@/components/lego_blocks/hooks/shared/useUILayoutBlock'
import GoogleWorkspaceViewerBlock from '@/components/lego_blocks/integrations/GoogleWorkspaceViewerBlock'
import {
  normalizeDescriptorBlock,
  parseGoogleDocFileIdBlock,
  resolveGoogleDocOpenUrlBlock,
} from '@/services/lego_blocks/integrations/googleDocDocumentCodecBlock'
import type { GoogleDocDocumentModelBlock } from '@/services/lego_blocks/units/googleDocDocumentSchemaBlock'
import {
  GoogleDocDocumentConflictError,
  readGoogleDocDocument,
  saveGoogleDocDocument,
} from '@/services/orchestrators/googleDocDocumentsOrch'
import {
  getOpenInSystemLabelOrch,
  openExternalUrlOrch,
  openVaultPathWithDefaultAppOrch,
  openVaultPathInSystemOrch,
} from '@/services/orchestrators/fileSystemOrch'
import {
  readGoogleDriveAuthOrch,
  type GoogleDriveAuthStateOrch,
} from '@/services/orchestrators/googleDriveAuthOrch'
import {
  listGoogleDriveDocumentsOrch,
  type GoogleDriveFilePickerItemOrch,
} from '@/services/orchestrators/googleDrivePickerOrch'
import { isGoogleDriveVaultOrch } from '@/services/orchestrators/googleDriveVaultOrch'
import { InputBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'

type ViewerModeBlock = 'view' | 'edit'

interface GoogleDocDocumentBlockProps {
  path: string
  initialMode?: ViewerModeBlock
  onSaved?: (result: { output_path: string; revision_path: string | null }) => void
  onClose?: () => void
  showCloseButton?: boolean
  className?: string
}

/** One line of plain text in the link settings; types like New Note. */
function GoogleDocTextFieldBlock({ value, onChange, placeholder, inputMode }: {
  value: string
  onChange: (next: string) => void
  placeholder: string
  inputMode?: 'text' | 'url'
}) {
  useEffect(() => { preloadInlineEditorBlock() }, [])
  return (
    <div className="flex h-9 w-full items-center rounded-md border border-border bg-background px-2 text-reading leading-5 text-foreground focus-within:border-ring">
      <InlineEditorBlock
        className="min-w-0 flex-1 overflow-hidden"
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        inputMode={inputMode}
        markdown={false}
      />
    </div>
  )
}

function GoogleDocDocumentBlock({
  path,
  initialMode = 'view',
  onSaved,
  onClose,
  showCloseButton = false,
  className,
}: GoogleDocDocumentBlockProps) {
  const { layout } = useUILayoutBlock()
  const isIosPhone = layout.surface === 'capacitor-ios' && layout.mode === 'phone'
  const [mode, setMode] = useState<ViewerModeBlock>(initialMode)
  const [document, setDocument] = useState<GoogleDocDocumentModelBlock | null>(null)
  const [draft, setDraft] = useState<GoogleDocDocumentModelBlock | null>(null)
  const [baseMtime, setBaseMtime] = useState<number | null>(null)
  const [baseHash, setBaseHash] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [openInSystemError, setOpenInSystemError] = useState<string | null>(null)
  const [showSettings, setShowSettings] = useState(false)
  const [showAdvancedFields, setShowAdvancedFields] = useState(false)
  const [conflict, setConflict] = useState<GoogleDocDocumentConflictError | null>(null)
  const [googleAuth, setGoogleAuth] = useState<GoogleDriveAuthStateOrch | null>(() => readGoogleDriveAuthOrch())
  const [pickerOpen, setPickerOpen] = useState(false)
  const [pickerQuery, setPickerQuery] = useState('')
  const [pickerItems, setPickerItems] = useState<GoogleDriveFilePickerItemOrch[]>([])
  const [pickerLoading, setPickerLoading] = useState(false)
  const [pickerError, setPickerError] = useState<string | null>(null)

  const loadDocument = useCallback(async () => {
    setLoading(true)
    setError(null)
    setSaveError(null)
    setConflict(null)
    try {
      const result = await readGoogleDocDocument(path)
      setDocument(result.document)
      setDraft(result.document)
      setBaseMtime(result.mtime)
      setBaseHash(result.hash)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Google document')
      setDocument(null)
      setDraft(null)
      setBaseMtime(null)
      setBaseHash(null)
    } finally {
      setLoading(false)
    }
  }, [path])

  useEffect(() => {
    setMode(initialMode)
    void loadDocument()
  }, [initialMode, loadDocument, path])

  useEffect(() => {
    if (!document) return
    setDraft(document)
  }, [document])

  const isEditing = mode === 'edit'

  const snapshotForCompare = useCallback((value: GoogleDocDocumentModelBlock | null): string => {
    if (!value) return ''
    return JSON.stringify({
      ...value,
      descriptor: normalizeDescriptorBlock(value.descriptor),
    })
  }, [])

  const hasChanges = useMemo(
    () => snapshotForCompare(draft) !== snapshotForCompare(document),
    [document, draft, snapshotForCompare],
  )

  const activeDocument = isEditing ? draft : document
  const openUrl = useMemo(
    () => (activeDocument ? resolveGoogleDocOpenUrlBlock(activeDocument.descriptor) : null),
    [activeDocument],
  )
  const filename = path.split('/').pop() || path
  const breadcrumb = path.split('/').slice(0, -1).join(' / ')
  const openInSystemLabel = getOpenInSystemLabelOrch()
  const canOpenInSystem = openInSystemLabel !== null
  const openInSystemButtonLabel = openInSystemLabel ?? 'System'
  const canOpenGoogleDocs = Boolean(openUrl) || canOpenInSystem
  const isGoogleDriveVault = useMemo(() => isGoogleDriveVaultOrch(), [])
  const hasGoogleConnection = Boolean(googleAuth?.accessToken)

  useEffect(() => {
    if (!isEditing) {
      setPickerOpen(false)
      setPickerQuery('')
      setPickerError(null)
      setShowAdvancedFields(false)
    }
  }, [isEditing])

  useEffect(() => {
    if (!showSettings) {
      setPickerOpen(false)
      setPickerQuery('')
      setPickerError(null)
      setShowAdvancedFields(false)
      return
    }
    setGoogleAuth(readGoogleDriveAuthOrch())
  }, [showSettings])

  const updateDescriptor = useCallback((updater: (current: GoogleDocDocumentModelBlock) => GoogleDocDocumentModelBlock) => {
    setDraft((current) => {
      if (!current) return current
      return updater(current)
    })
    setSaveError(null)
    setConflict(null)
  }, [])

  const handleSave = useCallback(async (): Promise<boolean> => {
    if (!draft || baseMtime === null) return false
    if (draft.isBinaryDocx) {
      setSaveError('This DOCX file is binary. Add Google Doc metadata in a .gdoc file to edit in-app.')
      return false
    }

    setSaving(true)
    setSaveError(null)
    setConflict(null)
    try {
      const result = await saveGoogleDocDocument({
        path,
        document: {
          ...draft,
          descriptor: normalizeDescriptorBlock(draft.descriptor),
        },
        baseMtime,
        baseHash,
      })
      const refreshed = await readGoogleDocDocument(path)
      setDocument(refreshed.document)
      setDraft(refreshed.document)
      setBaseMtime(refreshed.mtime)
      setBaseHash(refreshed.hash)
      onSaved?.(result)
      setMode('view')
      setShowSettings(false)
      return true
    } catch (err) {
      if (err instanceof GoogleDocDocumentConflictError) {
        setConflict(err)
        setSaveError(err.message)
      } else {
        setSaveError(err instanceof Error ? err.message : 'Failed to save Google document metadata')
      }
      return false
    } finally {
      setSaving(false)
    }
  }, [baseHash, baseMtime, draft, onSaved, path])

  const handleOpenInSystem = useCallback(() => {
    if (!canOpenInSystem) return
    setOpenInSystemError(null)
    void openVaultPathInSystemOrch(path).catch((err) => {
      setOpenInSystemError(err instanceof Error ? err.message : 'Failed to open file in system file manager')
    })
  }, [canOpenInSystem, path])

  const handleOpenGoogleDocs = useCallback(() => {
    setOpenInSystemError(null)
    if (openUrl) {
      void openExternalUrlOrch(openUrl).catch((err) => {
        setOpenInSystemError(err instanceof Error ? err.message : 'Failed to open Google Docs')
      })
      return
    }
    if (!canOpenInSystem) return
    void openVaultPathInSystemOrch(path).catch((err) => {
      setOpenInSystemError(err instanceof Error ? err.message : 'Failed to open file in system file manager')
    })
  }, [canOpenInSystem, openUrl, path])

  const handleOpenDocxInWord = useCallback(() => {
    setOpenInSystemError(null)
    void openVaultPathWithDefaultAppOrch(path).catch((err) => {
      setOpenInSystemError(err instanceof Error ? err.message : 'Failed to open DOCX in Word')
    })
  }, [path])

  const loadGoogleDocsPicker = useCallback(async (query: string) => {
    setPickerLoading(true)
    setPickerError(null)
    try {
      const items = await listGoogleDriveDocumentsOrch({
        query,
        pageSize: isIosPhone ? 15 : 24,
      })
      setPickerItems(items)
    } catch (err) {
      setPickerItems([])
      setPickerError(err instanceof Error ? err.message : 'Failed to load Google Drive documents')
    } finally {
      setPickerLoading(false)
    }
  }, [isIosPhone])

  useEffect(() => {
    if (!pickerOpen || !showSettings || !isEditing || !hasGoogleConnection) return
    const handle = window.setTimeout(() => {
      void loadGoogleDocsPicker(pickerQuery.trim())
    }, 220)
    return () => {
      window.clearTimeout(handle)
    }
  }, [hasGoogleConnection, isEditing, loadGoogleDocsPicker, pickerOpen, pickerQuery, showSettings])

  const handlePickGoogleDoc = useCallback((item: GoogleDriveFilePickerItemOrch) => {
    updateDescriptor((current) => ({
      ...current,
      descriptor: normalizeDescriptorBlock({
        ...current.descriptor,
        fileId: item.id,
        title: item.name,
        openUrl: item.webViewLink || `https://docs.google.com/document/d/${encodeURIComponent(item.id)}/edit`,
      }),
    }))
    setPickerOpen(false)
    setPickerQuery('')
    setPickerError(null)
  }, [updateDescriptor])

  const useLatestConflictVersion = useCallback(() => {
    if (!conflict) return
    setDocument(conflict.currentDocument)
    setDraft(conflict.currentDocument)
    setBaseMtime(conflict.currentMtime)
    setBaseHash(conflict.currentHash)
    setSaveError(null)
    setConflict(null)
  }, [conflict])

  const showWorkspaceViewer = !loading && !error && !activeDocument?.isBinaryDocx && Boolean(openUrl)

  return (
    <div className={cn('flex h-full min-h-0 flex-col bg-paper', className)}>
      <div className={cn(
        'ts-doc-header border-b border-border/50',
        isIosPhone ? 'px-4 py-3.5' : 'px-6 py-5',
      )}>
        <div className={cn(
          'flex items-start justify-between gap-3',
          isIosPhone && 'flex-col items-stretch',
        )}>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
              <span className="truncate font-medium">{filename}</span>
            </div>
            {breadcrumb && <div className="mt-0.5 truncate text-label leading-4 text-muted-foreground">{breadcrumb}</div>}
          </div>

          <div className={cn(
            'flex shrink-0 items-center gap-1',
            isIosPhone && 'w-full min-w-0 flex-wrap justify-start gap-1.5',
          )}>
            {!isEditing && (
              <IconButtonBlock size="sm" icon={APP_ICONS.edit} label="Edit Google document settings" onClick={() => {
                  setMode('edit')
                  setShowSettings(false)
                  setSaveError(null)
                  setConflict(null)
                }} />
            )}

            {isEditing && (
              <>
                <Button
                  type="button"
                  onClick={() => setShowSettings(v => !v)}
                  variant="outline" size="sm" on={showSettings}
                >
                  <APP_ICONS.options />
                  Settings
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    setMode('view')
                    setDraft(document)
                    setShowSettings(false)
                    setSaveError(null)
                    setConflict(null)
                  }}
                  variant="outline" size="sm"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  onClick={() => { void handleSave() }}
                disabled={!hasChanges && !saving}
                busy={saving}
                  size="sm"
                >
                  <Save />
                  Save
                </Button>
              </>
            )}

            <Button size="sm" variant="outline"
              type="button"
              onClick={handleOpenGoogleDocs}
              disabled={!canOpenGoogleDocs}
              title={openUrl
                ? 'Open in Google Docs'
                : canOpenInSystem
                  ? `Open file in ${openInSystemButtonLabel}`
                  : 'Add file ID or open URL in Settings to enable Google Docs open'}
            >
              <APP_ICONS.openOutside />
              <span className="hidden sm:inline">Google Docs</span>
            </Button>

            <Button size="sm" variant="outline"
              type="button"
              onClick={handleOpenInSystem}
              disabled={!canOpenInSystem}
              title={canOpenInSystem ? `Open file in ${openInSystemButtonLabel}` : 'Open in system file manager is unavailable on web'}
            >
              <FolderOpen />
              <span className="hidden sm:inline">{openInSystemButtonLabel}</span>
            </Button>

            {showCloseButton && onClose && <DocumentExplorerButtonBlock path={path} onClose={onClose} saveFirst={async () => !isEditing || !hasChanges || await handleSave()} />}
            {showCloseButton && onClose && (
              <IconButtonBlock size="sm" icon={X} label="Close" onClick={onClose} />
            )}
          </div>
        </div>
      </div>

      {showSettings && isEditing && draft && (
        <div className={cn(
          'grid gap-2 border-b border-border/40 bg-muted/25',
          isIosPhone ? 'grid-cols-1 px-4 py-3' : 'grid-cols-2 px-6 py-4',
        )}>
          <div className={cn(
            'space-y-2 rounded-md border border-border/60 bg-background/65 p-2.5',
            isIosPhone ? 'col-span-1' : 'col-span-2',
          )}>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                onClick={() => setPickerOpen((value) => !value)}
                disabled={!hasGoogleConnection}
                variant="outline" size="sm"
              >
                {pickerOpen ? 'Hide Drive Docs' : 'Pick from Drive'}
              </Button>
              {isGoogleDriveVault && (
                <Button
                  type="button"
                  onClick={() => setShowAdvancedFields((value) => !value)}
                  variant="outline" size="sm"
                >
                  {showAdvancedFields ? 'Hide Advanced' : 'Show Advanced'}
                </Button>
              )}
            </div>

            {pickerOpen && hasGoogleConnection && (
              <div className="space-y-2">
                <InputBlock
                  type="text"
                  value={pickerQuery}
                  onChange={(event) => setPickerQuery(event.target.value)}
                  placeholder="Search Google Docs"
                  className="h-8 w-full px-2 text-label leading-4"
                />
                <div className="max-h-44 overflow-auto rounded-md border border-border/60 bg-background/70">
                  {pickerLoading && (
                    <StateLineBlock kind="waiting">Asking Google for your docs</StateLineBlock>
                  )}
                  {!pickerLoading && pickerItems.length === 0 && (
                    <StateLineBlock kind="empty">No Google Docs with that name.</StateLineBlock>
                  )}
                  {!pickerLoading && pickerItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handlePickGoogleDoc(item)}
                      className="flex w-full items-center justify-between gap-3 border-b border-border/40 px-2.5 py-2 text-left text-label leading-4 last:border-b-0 hover:bg-muted/60"
                    >
                      <span className="min-w-0 truncate">{item.name}</span>
                      <span className="shrink-0 text-micro text-muted-foreground">{item.id.slice(0, 8)}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {pickerError && <StateLineBlock kind="failed" inline>{pickerError}</StateLineBlock>}

            {!hasGoogleConnection && (
              <div className="text-caption text-muted-foreground">
                Connect Google in Settings {'>'} Connections only if you want Drive picker. Opening/editing docs does not require OAuth setup here.
              </div>
            )}
          </div>

          {(!isGoogleDriveVault || showAdvancedFields) && (
            <>
              <label className="space-y-1 text-label leading-4 text-muted-foreground">
                <span className="font-medium text-foreground">Google file ID</span>
                <GoogleDocTextFieldBlock
                  value={draft.descriptor.fileId ?? ''}
                  onChange={(value) => {
                    updateDescriptor((current) => ({
                      ...current,
                      descriptor: normalizeDescriptorBlock({
                        ...current.descriptor,
                        fileId: value,
                      }),
                    }))
                  }}
                  placeholder="1AbCdEf..."
                />
              </label>
              <label className="space-y-1 text-label leading-4 text-muted-foreground">
                <span className="font-medium text-foreground">Open URL (optional)</span>
                <GoogleDocTextFieldBlock
                  value={draft.descriptor.openUrl ?? ''}
                  onChange={(value) => {
                    updateDescriptor((current) => ({
                      ...current,
                      descriptor: normalizeDescriptorBlock({
                        ...current.descriptor,
                        openUrl: value,
                        fileId: parseGoogleDocFileIdBlock(value) ?? current.descriptor.fileId,
                      }),
                    }))
                  }}
                  placeholder="https://docs.google.com/document/d/.../edit"
                  inputMode="url"
                />
              </label>
              <label className="space-y-1 text-label leading-4 text-muted-foreground">
                <span className="font-medium text-foreground">Embed view URL (optional)</span>
                <GoogleDocTextFieldBlock
                  value={draft.descriptor.embedViewUrl ?? ''}
                  onChange={(value) => {
                    updateDescriptor((current) => ({
                      ...current,
                      descriptor: normalizeDescriptorBlock({
                        ...current.descriptor,
                        embedViewUrl: value,
                      }),
                    }))
                  }}
                  placeholder="https://docs.google.com/document/d/.../preview"
                  inputMode="url"
                />
              </label>
              <label className="space-y-1 text-label leading-4 text-muted-foreground">
                <span className="font-medium text-foreground">Embed edit URL (optional)</span>
                <GoogleDocTextFieldBlock
                  value={draft.descriptor.embedEditUrl ?? ''}
                  onChange={(value) => {
                    updateDescriptor((current) => ({
                      ...current,
                      descriptor: normalizeDescriptorBlock({
                        ...current.descriptor,
                        embedEditUrl: value,
                      }),
                    }))
                  }}
                  placeholder="https://docs.google.com/document/d/.../edit?rm=minimal"
                  inputMode="url"
                />
              </label>
            </>
          )}

          {isGoogleDriveVault && !showAdvancedFields && (
            <div className={cn(
              'text-label leading-4 text-muted-foreground',
              isIosPhone ? 'col-span-1' : 'col-span-2',
            )}>
              Google Drive vault detected. Manual IDs/URLs are hidden by default.
            </div>
          )}
        </div>
      )}

      <DocumentProblemBlock message={openInSystemError} className="mx-6 mt-3" />

      <DocumentProblemBlock message={saveError} onLoadLatest={conflict ? useLatestConflictVersion : undefined} className="mx-6 mt-3" />

      <div className={cn(
        'min-h-0 flex-1',
        showWorkspaceViewer
          ? 'overflow-hidden'
          : (isIosPhone ? 'px-3 pb-3 pt-3' : 'px-6 py-5'),
      )}>
        {loading && (
          <LoadingStateBlock shape="text" label="Opening the document" />
        )}

        {!loading && error && (
          <DocumentFailedBlock what="This document" message={error} />
        )}

        {!loading && !error && activeDocument?.isBinaryDocx && (
          <EmptyStateBlock
            fill
            icon={FileText}
            title="Word documents open in Word"
            description={canOpenInSystem ? 'Thinking Space cannot show this kind of file yet.' : 'Thinking Space cannot show this kind of file yet. The desktop app can open it in Word for you.'}
            action={canOpenInSystem ? { label: 'Open in Word', onClick: handleOpenDocxInWord, icon: APP_ICONS.openOutside } : undefined}
          />
        )}

        {!loading && !error && !activeDocument?.isBinaryDocx && !openUrl && (
          <EmptyStateBlock
            fill
            icon={FileText}
            title="Not linked to a Google Doc yet"
            description={isGoogleDriveVault
              ? 'Pick it from Drive in this file\'s settings, or open the file in Google Docs once.'
              : 'Add the document\'s address or ID in this file\'s settings.'}
          />
        )}

        {showWorkspaceViewer && (
          <GoogleWorkspaceViewerBlock
            title={`Google document ${filename}`}
            url={openUrl!}
          />
        )}
      </div>
    </div>
  )
}

export default memo(GoogleDocDocumentBlock)
