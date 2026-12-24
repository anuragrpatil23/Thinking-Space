import { useCallback, type ReactNode } from 'react'
import AiRunsPanelBlock from '@/components/lego_blocks/integrations/AiRunsPanelBlock'
import DebugPanelBlock from '@/components/lego_blocks/integrations/DebugPanelBlock'
import RuntimeErrorSurfaceBlock from '@/components/lego_blocks/integrations/RuntimeErrorSurfaceBlock'
import type { useRuntimeErrorsAndDebugLogBlock } from '@/components/lego_blocks/hooks/shared/useRuntimeErrorsAndDebugLogBlock'
import DebugToastBlock from '@/components/lego_blocks/units/DebugToastBlock'
import RuntimeErrorBoundaryBlock from '@/components/lego_blocks/units/RuntimeErrorBoundaryBlock'
import { sameRuntimeErrorReport } from '@/components/lego_blocks/units/appShellPartsBlock'
import { formatRuntimeErrorReportForClipboardBlock, formatRuntimeErrorReportsForClipboardBlock } from '@/services/lego_blocks/units/runtimeErrorBlock'

/**
 * What stands around the app when something goes wrong in it: the screen in its place when it
 * cannot be drawn, the error cards and the notice over it, and the two consoles (debug, AI runs).
 */
export default function AppErrorFrameBlock({ currentRoute, errors, aiRunsOpen, onCloseAiRuns, children }: {
  currentRoute: string
  errors: ReturnType<typeof useRuntimeErrorsAndDebugLogBlock>
  aiRunsOpen: boolean
  onCloseAiRuns: () => void
  children: ReactNode
}) {
  const { runtimeErrorReports, runtimeErrorCopiedToken, debugPanelOpen, setDebugPanelOpen, debugLogEntries, setDebugLogEntries, debugToast, setDebugToast, setDebugUnreadCount, debugToastTimerRef, copyRuntimeErrorText, handleCopyRuntimeErrorReport, handleCopyAllRuntimeErrors, handleDismissRuntimeErrorReport, handleClearRuntimeErrors, handleFatalRuntimeError, openDebugPanel } = errors
  // The closed panels stay mounted, so they get the same functions every time (memo: a switch of place skips them)
  const closeDebugPanel = useCallback(() => setDebugPanelOpen(false), [setDebugPanelOpen])
  const clearDebugLog = useCallback(() => { setDebugLogEntries([]); setDebugUnreadCount(0) }, [setDebugLogEntries, setDebugUnreadCount])

  return (
    <RuntimeErrorBoundaryBlock
      location={currentRoute}
      onError={handleFatalRuntimeError}
      renderFallback={(report) => {
        const fallbackReports = runtimeErrorReports.some(existing => sameRuntimeErrorReport(existing, report))
          ? runtimeErrorReports
          : [report, ...runtimeErrorReports]
        return (
          <RuntimeErrorSurfaceBlock
            reports={fallbackReports}
            fatalReport={report}
            copiedToken={runtimeErrorCopiedToken}
            onCopyReport={(reportId) => {
              const matched = reportId === report.id
                ? report
                : fallbackReports.find((candidate) => candidate.id === reportId)
              if (!matched) return
              void copyRuntimeErrorText(formatRuntimeErrorReportForClipboardBlock(matched), matched.id)
            }}
            onCopyAll={() => {
              void copyRuntimeErrorText(formatRuntimeErrorReportsForClipboardBlock(fallbackReports), 'all')
            }}
            onDismissReport={handleDismissRuntimeErrorReport}
            onClearReports={handleClearRuntimeErrors}
            onReloadApp={() => window.location.reload()}
          />
        )
      }}
    >
      <>
        {children}
        <RuntimeErrorSurfaceBlock
          reports={runtimeErrorReports}
          copiedToken={runtimeErrorCopiedToken}
          onCopyReport={handleCopyRuntimeErrorReport}
          onCopyAll={handleCopyAllRuntimeErrors}
          onDismissReport={handleDismissRuntimeErrorReport}
          onClearReports={handleClearRuntimeErrors}
        />
        <DebugPanelBlock
          entries={debugLogEntries}
          isOpen={debugPanelOpen}
          onClose={closeDebugPanel}
          onClear={clearDebugLog}
        />
        <AiRunsPanelBlock isOpen={aiRunsOpen} onClose={onCloseAiRuns} />
        {debugToast && (
          <div
            className="pointer-events-none fixed right-4 z-[100]"
            style={{ bottom: 'calc(var(--ltm-safe-bottom, 0px) + 5.5rem)' }}
          >
            <DebugToastBlock
              entry={debugToast}
              onDismiss={() => {
                setDebugToast(null)
                if (debugToastTimerRef.current !== null) {
                  window.clearTimeout(debugToastTimerRef.current)
                  debugToastTimerRef.current = null
                }
              }}
              onOpenPanel={openDebugPanel}
            />
          </div>
        )}
      </>
    </RuntimeErrorBoundaryBlock>
  )
}
