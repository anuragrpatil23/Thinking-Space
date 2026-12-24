// Tiny config UI for ntfy.sh failure notifications. Lives at the top of the
// schedules list page when no schedule is selected. Topic is a public
// namespace on ntfy.sh — encourage a hard-to-guess suffix.

import { useCallback, useEffect, useState } from 'react'
import { InlineEditorBlock } from '@/components/lego_blocks/units/ui/InlineEditorBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { Switch } from '@/components/lego_blocks/units/ui/switch'
import { cn } from '@/lib/utils'
import {
  getNotificationsConfigBlock,
  setNotificationsConfigBlock,
  testNotificationBlock,
  type NotificationsConfigBlock,
} from '@/services/lego_blocks/integrations/schedulesBlock'
import { InputBlock, FIELD_FRAME_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/ControlsBlock'
import { WorkspacePanelBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { HeadingBlock } from '@/components/lego_blocks/units/ui/HeadingBlock'
import { StateLineBlock } from '@/components/lego_blocks/units/ui/StateBlock'

const FIELD_LABEL = 'text-label leading-4 font-medium text-muted-foreground mb-1'
const INPUT_BASE = 'w-full px-2.5'

export default function NotificationsConfigBlock() {
  const [cfg, setCfg] = useState<NotificationsConfigBlock | null>(null)
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [feedbackTone, setFeedbackTone] = useState<'ok' | 'err'>('ok')

  useEffect(() => {
    getNotificationsConfigBlock().then(setCfg).catch(() => setCfg(null))
  }, [])

  const save = useCallback(async (next: Partial<NotificationsConfigBlock>) => {
    setBusy(true)
    setFeedback(null)
    try {
      const updated = await setNotificationsConfigBlock(next)
      setCfg(updated)
    } catch (err) {
      setFeedbackTone('err')
      setFeedback(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setBusy(false)
    }
  }, [])

  const handleTest = useCallback(async () => {
    setBusy(true)
    setFeedback(null)
    try {
      const res = await testNotificationBlock()
      if (res.sent) {
        setFeedbackTone('ok')
        setFeedback('Test sent — check your ntfy app.')
      } else {
        setFeedbackTone('err')
        setFeedback(`Not sent: ${res.reason ?? 'unknown'}`)
      }
    } catch (err) {
      setFeedbackTone('err')
      setFeedback(err instanceof Error ? err.message : 'Test failed')
    } finally {
      setBusy(false)
    }
  }, [])

  if (!cfg) {
    return (
      <WorkspacePanelBlock><StateLineBlock kind="waiting">Reading how you are told…</StateLineBlock></WorkspacePanelBlock>
    )
  }

  return (
    <WorkspacePanelBlock className="space-y-3 p-4">
      <HeadingBlock level="group">Failure notifications (ntfy.sh)</HeadingBlock>
      <p className="text-label leading-4 text-muted-foreground">
        Get a push notification on your phone when a scheduled run fails. Install{' '}
        <a href="https://ntfy.sh" target="_blank" rel="noreferrer" className="underline">
          ntfy
        </a>{' '}
        on your device, subscribe to the topic below.
      </p>
      <div className="grid grid-cols-3 gap-3">
        <div className="col-span-2">
          <div className={FIELD_LABEL}>Topic (keep it hard-to-guess)</div>
          <InputBlock
            className={INPUT_BASE}
            value={cfg.ntfy.topic ?? ''}
            onChange={(e) => setCfg({ ...cfg, ntfy: { ...cfg.ntfy, topic: e.target.value } })}
            onBlur={() => save({ ntfy: { ...cfg.ntfy, topic: cfg.ntfy.topic?.trim() || null } })}
            placeholder="my-thinkspc-a8f3c2"
          />
        </div>
        <div>
          <div className={FIELD_LABEL}>Server</div>
          <div className={cn(FIELD_FRAME_CLASS_BLOCK, 'flex min-h-8 items-center px-2.5 py-1 text-body')}>
            <InlineEditorBlock
              className="min-w-0 flex-1 overflow-hidden"
              value={cfg.ntfy.server}
              onChange={(next) => setCfg({ ...cfg, ntfy: { ...cfg.ntfy, server: next } })}
              onBlur={() => save({ ntfy: { ...cfg.ntfy, server: cfg.ntfy.server.trim() || 'ntfy.sh' } })}
              placeholder="ntfy.sh"
              ariaLabel="Server"
              markdown={false}
            />
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <label className="flex items-center gap-1.5 text-reading leading-5">
          <Switch
            checked={cfg.ntfy.onFailure}
            onCheckedChange={(v) => save({ ntfy: { ...cfg.ntfy, onFailure: v } })}
            disabled={busy}
          />
          Notify on failure
        </label>
        <label className="flex items-center gap-1.5 text-reading leading-5">
          <Switch
            checked={cfg.ntfy.onSuccess}
            onCheckedChange={(v) => save({ ntfy: { ...cfg.ntfy, onSuccess: v } })}
            disabled={busy}
          />
          Notify on success
        </label>
        <Button variant="outline" className="ml-auto" onClick={handleTest} busy={busy} disabled={!cfg.ntfy.topic}>
          Send test
        </Button>
      </div>
      {feedback && <StateLineBlock inline kind={feedbackTone === 'err' ? 'failed' : 'done'}>{feedback}</StateLineBlock>}
    </WorkspacePanelBlock>
  )
}
