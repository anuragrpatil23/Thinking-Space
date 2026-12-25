// The services in Settings ▸ Accounts: GitHub (the token that reads code repos). The same quiet row as the
// AI connections, opening its own sheet. The token stays with githubReposOrch on this device and is never
// written to the vault.

import { useCallback, useEffect, useState } from 'react'
import { ConnectionRowBlock, type ConnectionStatusBlock as Status } from '@/components/lego_blocks/units/ConnectionRowBlock'
import { ConnectionKeySheetBlock, type KeyTestResultBlock } from '@/components/lego_blocks/integrations/ConnectionKeySheetBlock'
import { keptHowBlock, thisDeviceLabelBlock } from '@/services/lego_blocks/units/thisDeviceLabelBlock'
import {
  clearGithubTokenOrch,
  loadGithubReposOrch,
  refreshGithubRepoOrch,
  saveGithubTokenOrch,
  type GithubReposStateOrch,
} from '@/services/orchestrators/githubReposOrch'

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
  const [open, setOpen] = useState(false)
  const [github, setGithub] = useState<GithubReposStateOrch | null>(null)
  const device = thisDeviceLabelBlock().replace(/^This /, 'this ')

  const loadGithub = useCallback(async () => {
    setGithub(await loadGithubReposOrch().catch(() => null))
  }, [])
  useEffect(() => { void loadGithub() }, [loadGithub])

  const githubSaved = github?.token.saved ?? false
  const githubHint = (github?.token.hint ?? '').replace(/^…/, '') // the row and the sheet write their own "…"
  const githubProblem = github?.repos.find(repo => repo.problem)?.problem ?? null
  const githubStatus: Status = !githubSaved ? 'not-set' : githubProblem ? 'not-answering' : 'connected'
  const repoCount = github?.repos.length ?? 0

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
      <ConnectionRowBlock
        mark="github"
        name="GitHub"
        line={githubSaved
          ? `Token ending …${githubHint}${repoCount ? ` · reads ${plural(repoCount, 'repo')}` : ''}${github?.token.unmoved ? ' · not in the Keychain yet: it did not answer' : ''}`
          : 'Reads your code repos with a token you make there'}
        status={githubStatus}
        addLabel="Add token"
        onOpen={() => setOpen(true)}
      />

      {open && (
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
          onClose={() => setOpen(false)}
        />
      )}
    </>
  )
}
