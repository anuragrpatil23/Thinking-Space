import { type Dispatch, type MutableRefObject, type SetStateAction } from 'react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { DialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'
import { InputBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'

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
        title="Git commit"
        description="Enter a commit message for all pending changes in the current vault."
        width={512}
        busy={Boolean(gitActionRunning)}
        onClose={() => setGitCommitDialogOpen(false)}
        onSubmit={() => { void runGitAction('commit', gitCommitMessageDraft) }}
        footer={(
          <>
            <Button
              type="button"
              variant="outline"
              disabled={gitActionRunning === 'commit'}
              onClick={() => setGitCommitDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              busy={gitActionRunning === 'commit'}
            >
              Commit
            </Button>
          </>
        )}
      >
        <InputBlock
          ref={gitCommitMessageInputRef}
          type="text"
          value={gitCommitMessageDraft}
          onChange={(event) => setGitCommitMessageDraft(event.target.value)}
          disabled={gitActionRunning === 'commit'}
          placeholder="Commit message"
          className="h-10 w-full px-3 text-reading leading-5"
        />
      </DialogBlock>
    )}
    </>
  )
}
