import { useCallback, useEffect, useRef, useState } from 'react'
import { copyTextToClipboardBlock } from '@/services/lego_blocks/units/clipboardBlock'
import { addDebugLogListenerBlock, dispatchDebugLogBlock, installConsoleInterceptBlock, popsUpBlock, type DebugLogEntryBlock } from '@/services/lego_blocks/units/debugLogBlock'
import { captureUnhandledRejectionReportBlock, captureWindowErrorReportBlock, isBenignWindowErrorBlock, createRuntimeErrorReportBlock, formatRuntimeErrorReportForClipboardBlock, formatRuntimeErrorReportsForClipboardBlock, type RuntimeErrorReportBlock } from '@/services/lego_blocks/units/runtimeErrorBlock'
import { tellMainOfErrorBlock } from '@/services/lego_blocks/units/tellMainOfErrorBlock'
import { consumeRecentExcalidrawCrashMarkerBlock } from '@/services/lego_blocks/units/excalidrawCrashMarkerBlock'
import { sameRuntimeErrorReport, formatRuntimeErrorDebugDetailsBlock } from '@/components/lego_blocks/units/appShellPartsBlock'

/**
 * The shell's runtime-error reports and debug log, moved out of App.tsx unchanged (2026-12-18):
 * window errors and unhandled rejections become reports (twelve kept, duplicates dropped), each
 * also logged; copying a report; the debug log (500 entries), its unread count and its toast.
 */
export function useRuntimeErrorsAndDebugLogBlock({ currentRoute }: { currentRoute: string }) {
  const [runtimeErrorReports, setRuntimeErrorReports] = useState<RuntimeErrorReportBlock[]>([])
  const [runtimeErrorCopiedToken, setRuntimeErrorCopiedToken] = useState<string | null>(null)
  const [debugPanelOpen, setDebugPanelOpen] = useState(false)

  const [debugLogEntries, setDebugLogEntries] = useState<DebugLogEntryBlock[]>([])
  const [debugToast, setDebugToast] = useState<DebugLogEntryBlock | null>(null)
  const [debugUnreadCount, setDebugUnreadCount] = useState(0)

  const debugToastTimerRef = useRef<number | null>(null)

  const runtimeErrorCopyResetTimeoutRef = useRef<number | null>(null)

  const pushRuntimeErrorReport = useCallback((report: RuntimeErrorReportBlock) => {
    setRuntimeErrorReports((prev) => {
      if (prev.some(existing => sameRuntimeErrorReport(existing, report))) return prev
      dispatchDebugLogBlock({
        level: 'error',
        message: report.message,
        details: formatRuntimeErrorDebugDetailsBlock(report),
        stack: report.stack ?? report.componentStack ?? undefined,
        source: `runtime:${report.source}`,
      })
      return [report, ...prev].slice(0, 12)
    })
  }, [])

  const copyRuntimeErrorText = useCallback(async (text: string, token: string) => {
    try {
      await copyTextToClipboardBlock(text)
      setRuntimeErrorCopiedToken(token)
      if (runtimeErrorCopyResetTimeoutRef.current !== null) {
        window.clearTimeout(runtimeErrorCopyResetTimeoutRef.current)
      }
      runtimeErrorCopyResetTimeoutRef.current = window.setTimeout(() => {
        setRuntimeErrorCopiedToken((current) => (current === token ? null : current))
        runtimeErrorCopyResetTimeoutRef.current = null
      }, 2200)
    } catch (error) {
      pushRuntimeErrorReport(createRuntimeErrorReportBlock(error, {
        source: 'clipboard',
        title: 'Failed to copy runtime error',
        location: currentRoute,
      }))
    }
  }, [currentRoute, pushRuntimeErrorReport])

  const handleCopyRuntimeErrorReport = useCallback((reportId: string) => {
    const report = runtimeErrorReports.find((candidate) => candidate.id === reportId)
    if (!report) return
    void copyRuntimeErrorText(formatRuntimeErrorReportForClipboardBlock(report), report.id)
  }, [copyRuntimeErrorText, runtimeErrorReports])

  const handleCopyAllRuntimeErrors = useCallback(() => {
    if (runtimeErrorReports.length === 0) return
    void copyRuntimeErrorText(formatRuntimeErrorReportsForClipboardBlock(runtimeErrorReports), 'all')
  }, [copyRuntimeErrorText, runtimeErrorReports])

  const handleDismissRuntimeErrorReport = useCallback((reportId: string) => {
    setRuntimeErrorReports(prev => prev.filter(report => report.id !== reportId))
    setRuntimeErrorCopiedToken(prev => (prev === reportId ? null : prev))
  }, [])

  const handleClearRuntimeErrors = useCallback(() => {
    setRuntimeErrorReports([])
    setRuntimeErrorCopiedToken(null)
  }, [])

  const handleFatalRuntimeError = useCallback((report: RuntimeErrorReportBlock) => {
    pushRuntimeErrorReport(report)
  }, [pushRuntimeErrorReport])

  useEffect(() => {
    return () => {
      if (runtimeErrorCopyResetTimeoutRef.current !== null) {
        window.clearTimeout(runtimeErrorCopyResetTimeoutRef.current)
        runtimeErrorCopyResetTimeoutRef.current = null
      }
      if (debugToastTimerRef.current !== null) {
        window.clearTimeout(debugToastTimerRef.current)
        debugToastTimerRef.current = null
      }
    }
  }, [])

  useEffect(() => {
    const handleWindowError = (event: Event) => {
      if (isBenignWindowErrorBlock(event)) return
      pushRuntimeErrorReport(captureWindowErrorReportBlock(event, currentRoute))
    }

    const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
      pushRuntimeErrorReport(captureUnhandledRejectionReportBlock(event, currentRoute))
    }

    window.addEventListener('error', handleWindowError)
    window.addEventListener('unhandledrejection', handleUnhandledRejection)

    return () => {
      window.removeEventListener('error', handleWindowError)
      window.removeEventListener('unhandledrejection', handleUnhandledRejection)
    }
  }, [currentRoute, pushRuntimeErrorReport])

  useEffect(() => {
    const marker = consumeRecentExcalidrawCrashMarkerBlock()
    if (!marker) return
    pushRuntimeErrorReport(createRuntimeErrorReportBlock(
      new Error(
        `Excalidraw edit mode exited unexpectedly while opening "${marker.path}" during stage "${marker.stage}". ` +
        'The app appears to have restarted before the editor finished stabilizing.'
      ),
      {
        source: 'session-recovery',
        title: 'Excalidraw edit mode exited unexpectedly',
        location: marker.path,
      },
    ))
  }, [pushRuntimeErrorReport])

  // Install console intercept + subscribe to debug log events
  useEffect(() => {
    installConsoleInterceptBlock()
    return addDebugLogListenerBlock((entry) => {
      tellMainOfErrorBlock(entry)
      setDebugLogEntries(prev => [...prev, entry].slice(-500))
      if (entry.level === 'error' || entry.level === 'warn') setDebugUnreadCount(prev => prev + 1)
      if (popsUpBlock(entry)) {
        setDebugToast(entry)
        if (debugToastTimerRef.current !== null) window.clearTimeout(debugToastTimerRef.current)
        debugToastTimerRef.current = window.setTimeout(() => {
          setDebugToast(null)
          debugToastTimerRef.current = null
        }, 5000)
      }
    })
  }, [])

  const openDebugPanel = useCallback(() => {
    setDebugPanelOpen(true)
    setDebugUnreadCount(0)
    setDebugToast(null)
    if (debugToastTimerRef.current !== null) {
      window.clearTimeout(debugToastTimerRef.current)
      debugToastTimerRef.current = null
    }
  }, [])

  return { runtimeErrorReports, runtimeErrorCopiedToken, debugPanelOpen, setDebugPanelOpen, debugLogEntries, setDebugLogEntries, debugToast, setDebugToast, debugUnreadCount, setDebugUnreadCount, debugToastTimerRef, copyRuntimeErrorText, handleCopyRuntimeErrorReport, handleCopyAllRuntimeErrors, handleDismissRuntimeErrorReport, handleClearRuntimeErrors, handleFatalRuntimeError, openDebugPanel }
}
