import { memo, useEffect, useMemo, useState } from 'react'
import { FileText } from 'lucide-react'
import { useGoogleDocFileBlock } from '@/components/lego_blocks/hooks/shared/useGoogleDocFileBlock'
import { useOpenOutsideBlock } from '@/components/lego_blocks/hooks/shared/useOpenOutsideBlock'
import { useUILayoutBlock } from '@/components/lego_blocks/hooks/shared/useUILayoutBlock'
import { GoogleDocHeaderBlock } from '@/components/lego_blocks/integrations/GoogleDocHeaderBlock'
import { GoogleDocSettingsBlock } from '@/components/lego_blocks/integrations/GoogleDocSettingsBlock'
import GoogleWorkspaceViewerBlock from '@/components/lego_blocks/integrations/GoogleWorkspaceViewerBlock'
import { DocumentFailedBlock, DocumentProblemBlock } from '@/components/lego_blocks/units/DocumentStateBlock'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { EmptyStateBlock, LoadingStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { cn } from '@/lib/utils'
import { resolveGoogleDocOpenUrlBlock } from '@/services/lego_blocks/integrations/googleDocDocumentCodecBlock'
import { isGoogleDriveVaultOrch } from '@/services/orchestrators/googleDriveVaultOrch'

interface GoogleDocDocumentBlockProps {
  path: string
  initialMode?: 'view' | 'edit'
  onSaved?: (result: { output_path: string; revision_path: string | null }) => void
  onClose?: () => void
  showCloseButton?: boolean
  className?: string
}

/** A file that stands for a Google Doc: the document as Google shows it, and which one it is. */
function GoogleDocDocumentBlock({ path, initialMode = 'view', onSaved, onClose, showCloseButton = false, className }: GoogleDocDocumentBlockProps) {
  const { layout } = useUILayoutBlock()
  const isPhone = layout.surface === 'capacitor-ios' && layout.mode === 'phone'
  const file = useGoogleDocFileBlock({ path, initialMode, onSaved })
  const { shown, isEditing, loading, error } = file
  const outside = useOpenOutsideBlock(path)
  const [showSettings, setShowSettings] = useState(false)
  useEffect(() => { if (!isEditing) setShowSettings(false) }, [isEditing])

  const openUrl = useMemo(() => (shown ? resolveGoogleDocOpenUrlBlock(shown.descriptor) : null), [shown])
  const filename = path.split('/').pop() || path
  const showWorkspaceViewer = !loading && !error && !shown?.isBinaryDocx && Boolean(openUrl)

  return (
    <div className={cn('flex h-full min-h-0 flex-col bg-paper', className)}>
      <GoogleDocHeaderBlock
        path={path}
        file={file}
        outside={outside}
        openUrl={openUrl}
        isPhone={isPhone}
        settingsShown={showSettings}
        onToggleSettings={() => setShowSettings((on) => !on)}
        onClose={showCloseButton ? onClose : undefined}
      />

      {showSettings && isEditing && shown && (
        <GoogleDocSettingsBlock descriptor={shown.descriptor} onChange={file.describe} isPhone={isPhone} />
      )}

      <DocumentProblemBlock message={outside.problem} className="mx-6 mt-3" />

      <DocumentProblemBlock message={file.saveError} onLoadLatest={file.takeLatest} className="mx-6 mt-3" />

      <div className={cn(
        'min-h-0 flex-1',
        showWorkspaceViewer
          ? 'overflow-hidden'
          : (isPhone ? 'px-3 pb-3 pt-3' : 'px-6 py-5'),
      )}>
        {loading && (
          <LoadingStateBlock shape="text" label="Opening the document" />
        )}

        {!loading && error && (
          <DocumentFailedBlock what="This document" message={error} />
        )}

        {!loading && !error && shown?.isBinaryDocx && (
          <EmptyStateBlock
            fill
            icon={FileText}
            title="Word documents open in Word"
            description={outside.systemLabel !== null ? 'Thinking Space cannot show this kind of file yet.' : 'Thinking Space cannot show this kind of file yet. The desktop app can open it in Word for you.'}
            action={outside.systemLabel !== null ? { label: 'Open in Word', onClick: () => outside.openInApp('Failed to open DOCX in Word'), icon: APP_ICONS.openOutside } : undefined}
          />
        )}

        {!loading && !error && !shown?.isBinaryDocx && !openUrl && (
          <EmptyStateBlock
            fill
            icon={FileText}
            title="Not linked to a Google Doc yet"
            description={isGoogleDriveVaultOrch()
              ? 'Open the file in Google Docs once, or add the document\'s address or ID in this file\'s settings.'
              : 'Add the document\'s address or ID in this file\'s settings.'}
          />
        )}

        {showWorkspaceViewer && openUrl && (
          <GoogleWorkspaceViewerBlock
            title={`Google document ${filename}`}
            url={openUrl}
          />
        )}
      </div>
    </div>
  )
}

export default memo(GoogleDocDocumentBlock)
