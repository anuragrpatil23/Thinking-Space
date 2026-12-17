import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { ConfirmDialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'

// "Are you sure?" as one awaited line, for code that used to call the
// browser's own confirm box:
//
//   const { confirm, confirmDialog } = useConfirmDialogBlock()
//   if (!await confirm({ title: 'Delete "Trip"?', confirmLabel: 'Delete', destructive: true })) return
//
// Draw `confirmDialog` once, anywhere in the component.

export interface ConfirmQuestionBlock {
  /** The question, naming the thing. */
  title: string
  /** What will happen, and whether it can be undone. */
  description?: ReactNode
  /** The verb again: "Delete", never "OK". */
  confirmLabel: string
  cancelLabel?: string
  destructive?: boolean
}

export function useConfirmDialogBlock(): {
  confirm: (question: ConfirmQuestionBlock) => Promise<boolean>
  confirmDialog: ReactNode
} {
  const [question, setQuestion] = useState<ConfirmQuestionBlock | null>(null)
  const answerRef = useRef<((yes: boolean) => void) | null>(null)

  const settle = useCallback((yes: boolean) => {
    const answer = answerRef.current
    answerRef.current = null
    setQuestion(null)
    answer?.(yes)
  }, [])

  const confirm = useCallback((next: ConfirmQuestionBlock) => new Promise<boolean>((resolve) => {
    // A second question replaces the first, which was never answered: that is a no.
    answerRef.current?.(false)
    answerRef.current = resolve
    setQuestion(next)
  }), [])

  // Leaving the page is a no as well, so nothing waits forever.
  useEffect(() => () => { answerRef.current?.(false); answerRef.current = null }, [])

  return {
    confirm,
    confirmDialog: question && (
      <ConfirmDialogBlock {...question} onConfirm={() => settle(true)} onCancel={() => settle(false)} />
    ),
  }
}
