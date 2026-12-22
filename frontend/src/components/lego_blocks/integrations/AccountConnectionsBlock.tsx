// The services in Settings ▸ Accounts: GitHub (the token that reads code repos)
// and Google Drive (the sign-in behind Pick from Drive). The same quiet rows as the
// AI connections, each opening its own sheet. Nothing about how either is stored
// changes: the GitHub token stays with githubReposOrch on this device, the Google
// sign-in with googleDriveAuthOrch; neither is ever written to the vault.

import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { DialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'
import { InputBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'
import { ConnectionRowBlock, ConnectionStatusBlock, type ConnectionStatusBlock as Status } from '@/components/lego_blocks/units/ConnectionRowBlock'
import { ConnectionMarkBlock } from '@/components/lego_blocks/units/ConnectionMarkBlock'
import { ConnectionKeySheetBlock, type KeyTestResultBlock } from '@/components/lego_blocks/integrations/ConnectionKeySheetBlock'
import { useGoogleDocsSettingsBlock } from '@/components/lego_blocks/hooks/shared/useGoogleDocsSettingsBlock'
import { keptHowBlock, thisDeviceLabelBlock } from '@/services/lego_blocks/units/thisDeviceLabelBlock'
import { showTabNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import {
  clearGithubTokenOrch,
  isGithubReposOfferedOrch,
  loadGithubReposOrch,
  refreshGithubRepoOrch,
  saveGithubTokenOrch,
  type GithubReposStateOrch,
} from '@/services/orchestrators/githubReposOrch'

type AccountIdBlock = 'github' | 'google'

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`
}

/** One small request with the saved token: ask GitHub for the first repo's newest commit. */
async function testGithubBlock(): Promise<KeyTestResultBlock> {
  const before = await loadGithubReposOrch()
  const first = before.repos[0]
  if (!first) return { ok: true }
  await refreshGithubRepoOrch(first.id)
  const after = await loadGithubReposOrch()
  const problem = after.repos.find(repo => repo.id === first.id)?.problem
  return problem ? { ok: false, message: `GitHub answered: ${problem}` } : { ok: true }
}

export default function AccountConnectionsBlock() {
  const [open, setOpen] = useState<AccountIdBlock | null>(null)
  const [github, setGithub] = useState<GithubReposStateOrch | null>(null)
  const [googleError, setGoogleError] = useState<string | null>(null)
  const [googleMessage, setGoogleMessage] = useState<string | null>(null)
  const google = useGoogleDocsSettingsBlock({ setError: setGoogleError, setMessage: setGoogleMessage })
  const githubOffered = isGithubReposOfferedOrch()
  const device = thisDeviceLabelBlock().replace(/^This /, 'this ')

  const loadGithub = useCallback(async () => {
    if (!githubOffered) return
    setGithub(await loadGithubReposOrch().catch(() => null))
  }, [githubOffered])
  useEffect(() => { void loadGithub() }, [loadGithub])
  useEffect(() => {
    if (googleMessage) showTabNoticeBlock({ text: googleMessage })
  }, [googleMessage])

  const githubSaved = github?.token.saved ?? false
  const githubHint = (github?.token.hint ?? '').replace(/^…/, '') // the row and the sheet write their own "…"
  const githubProblem = github?.repos.find(repo => repo.problem)?.problem ?? null
  const githubStatus: Status = !githubSaved ? 'not-set' : githubProblem ? 'not-answering' : 'connected'
  const repoCount = github?.repos.length ?? 0
  const googleStatus: Status = google.googleDriveConnected ? 'connected' : 'not-set'

  // Main (or this device's reader) asks GitHub first and keeps the new token only if
  // it is accepted; a refusal throws, the sheet shows why, and the saved token stays.
  const saveGithub = async (token: string): Promise<KeyTestResultBlock> => {
    try {
      await saveGithubTokenOrch(token)
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : 'GitHub did not accept this token.' }
    }
    await loadGithub()
    return { ok: true }
  }

  return (
    <>
      {githubOffered && (
        <ConnectionRowBlock
          mark="github"
          name="GitHub"
          line={githubSaved
            ? `Token ending …${githubHint}${repoCount ? ` · reads ${plural(repoCount, 'repo')}` : ''}${github?.token.unmoved ? ' · not in the Keychain yet: it did not answer' : ''}`
            : 'A token that can read your code repos. Make one at github.com/settings/tokens'}
          status={githubStatus}
          addLabel="Add token"
          onOpen={() => setOpen('github')}
        />
      )}
      <ConnectionRowBlock
        mark="google"
        name="Google Drive"
        line={google.googleDriveConnected ? `${google.googleDriveEmail ?? 'Signed in'} · Pick from Drive` : 'Only for Pick from Drive. Docs and Sheets open without it.'}
        status={googleStatus}
        addLabel="Connect"
        onOpen={() => { setGoogleError(null); setOpen('google') }}
      />

      {open === 'github' && (
        <ConnectionKeySheetBlock
          mark="github"
          name="GitHub"
          status={githubStatus}
          savedHint={githubSaved ? githubHint : null}
          facts={repoCount ? [['Reads', plural(repoCount, 'repo')]] : []}
          keyLabel="Token"
          placeholder="github_pat_…"
          whereToGet="Make a fine-grained token at github.com/settings/tokens with read-only Contents access to just your code repos, and paste it here."
          shapeCheck={(key) => /^(github_pat_|ghp_)/.test(key) ? { ok: true, text: 'Looks like a GitHub token.' } : { ok: false, text: 'GitHub tokens start with github_pat_ or ghp_.' }}
          saveAndTest={saveGithub}
          test={repoCount ? testGithubBlock : undefined}
          remove={githubSaved ? async () => { await clearGithubTokenOrch(); await loadGithub() } : undefined}
          removeWarning="Removing it also deletes what was downloaded with it. Code folders that are not on this device stop opening until you add a token again."
          savedNotice="GitHub token saved."
          keptWhere={device}
          keptHow={github?.token.unmoved ? '' : keptHowBlock()}
          testedId="github"
          onClose={() => setOpen(null)}
        />
      )}

      {open === 'google' && (
        <DialogBlock
          title="Google Drive"
          description={<span className="flex items-center gap-3"><ConnectionMarkBlock id="google" size={40} /><ConnectionStatusBlock status={googleStatus} /></span>}
          onClose={() => setOpen(null)}
          busy={google.googleDriveAuthBusy}
          footer={(
            <>
              {google.googleDriveConnected
                ? <Button type="button" size="sm" variant="outline" onClick={google.onDisconnectGoogleDrive}>Disconnect</Button>
                : <Button type="button" size="sm" disabled={google.googleDriveAuthBusy} onClick={() => { void google.onConnectGoogleDrive() }}>{google.googleDriveAuthBusy ? 'Connecting…' : 'Connect'}</Button>}
              <Button type="button" size="sm" variant={google.googleDriveConnected ? 'default' : 'outline'} onClick={() => setOpen(null)}>Done</Button>
            </>
          )}
        >
          <div className="space-y-3">
            {google.googleDriveConnected && google.googleDriveEmail && (
              <p className="text-body text-foreground">Signed in as {google.googleDriveEmail}</p>
            )}
            <p className="text-body text-muted-foreground">
              Docs and Sheets open from the in-app Google view with no setup. Connecting is only for Pick from Drive, and needs an OAuth client ID from Google Cloud.
            </p>
            <label className="block space-y-1.5">
              <span className="text-label font-medium text-foreground">OAuth client ID</span>
              <span className="flex items-center gap-2">
                <InputBlock
                  value={google.googleOauthClientIdInput}
                  onChange={(event) => google.setGoogleOauthClientIdInput(event.target.value)}
                  placeholder="1234567890-xxxx.apps.googleusercontent.com"
                  className="min-w-0 flex-1 font-mono"
                  spellCheck={false}
                  autoCapitalize="none"
                  autoCorrect="off"
                />
                <Button type="button" size="sm" variant="outline" onClick={google.onSaveGoogleOauthClientId}>Save</Button>
              </span>
            </label>
            {googleError && <p className="text-label text-destructive">{googleError}</p>}
            <p className="text-caption text-muted-foreground">Kept on {device} only, never in your Thinking Space folder.</p>
          </div>
        </DialogBlock>
      )}
    </>
  )
}
