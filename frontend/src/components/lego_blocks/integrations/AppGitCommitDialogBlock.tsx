import { type Dispatch, type MutableRefObject, type SetStateAction } from 'react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { DialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'

/** The shell's git commit-message dialog, moved out of App.tsx unchanged (2026-12-18). */
export default function AppGitCommitDialogBlock({
  gitActionRunning,
  gitCommitDialogOpen,
  gitCommitMessageDraft,
  gitCommitMessageInputRef,
  runGitAction,
  setGitCommitDialogOpen,
  setGitCommitMessageDraft,
}: {
  gitActionRunning: "commit" | "push" | null
  gitCommitDialogOpen: boolean
  gitCommitMessageDraft: string
  gitCommitMessageInputRef: MutableRefObject<HTMLInputElement | null>
  runGitAction: (mode: "commit" | "push", commitMessageInput?: string | null) => Promise<void>
  setGitCommitDialogOpen: Dispatch<SetStateAction<boolean>>
  setGitCommitMessageDraft: Dispatch<SetStateAction<string>>
}) {
  return (
    <>
    {gitCommitDialogOpen && (
      <DialogBlock
        title="Git Commit"
        description="Enter a commit message for all pending changes in the current vault."
        width={512}
        busy={Boolean(gitActionRunning)}
        onClose={() => setGitCommitDialogOpen(false)}
        onSubmit={() => { void runGitAction('commit', gitCommitMessageDraft) }}
        footer={(
          <>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={gitActionRunning === 'commit'}
              onClick={() => setGitCommitDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={gitActionRunning === 'commit'}
            >
              {gitActionRunning === 'commit' ? <APP_ICONS.loading className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
              Commit
            </Button>
          </>
        )}
      >
        <input
          ref={gitCommitMessageInputRef}
          type="text"
          value={gitCommitMessageDraft}
          onChange={(event) => setGitCommitMessageDraft(event.target.value)}
          disabled={gitActionRunning === 'commit'}
          placeholder="Commit message"
          className="h-10 w-full rounded-lg border border-border/70 bg-background px-3 text-sm outline-none focus:border-muted-foreground/70 focus:ring-2 focus:ring-muted-foreground/25 disabled:cursor-not-allowed disabled:opacity-50"
        />
      </DialogBlock>
    )}
    </>
  )
}
