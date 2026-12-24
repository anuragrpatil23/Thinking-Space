// Whether a recent AI session read or changed this note, and what that session was about.

import { useMemo } from 'react'

import { useSessionTelemetryBlock } from '@/components/lego_blocks/hooks/units/useSessionTelemetryBlock'

export function useNoteAiTouchBlock(path: string, enabled: boolean) {
  const sessionTelemetry = useSessionTelemetryBlock(enabled)
  return useMemo(() => {
    if (!sessionTelemetry) return null
    const rel = path.replace(/^\.?\//, '')
    const kind = sessionTelemetry.all.files.get(rel) ?? sessionTelemetry.all.files.get(path)
    if (!kind) return null
    // Of several sessions, the one active last.
    const session = sessionTelemetry.sessions.find(s => s.files.has(rel) || s.files.has(path))
    return { kind, topic: session?.topic ?? '' }
  }, [path, sessionTelemetry])
}
