import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { SETTINGS_CONTROL_CLASS_BLOCK, SettingsGroupBlock, SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { cn } from '@/lib/utils'
import {
  addGithubRepoOrch,
  clearGithubTokenOrch,
  loadGithubReposOrch,
  refreshGithubRepoOrch,
  removeGithubRepoOrch,
  saveGithubTokenOrch,
  type GithubReposStateOrch,
} from '@/services/orchestrators/githubReposOrch'

// Settings for code repos read from GitHub, where the desktop's linked folders
// on disk cannot be reached. A repo joins only here, typed by the person, so a
// note or a link can never add one.

const held = (repo: GithubReposStateOrch['repos'][number]) => {
  if (!repo.commitSha) return 'not read yet'
  const when = repo.committedAt ? new Date(repo.committedAt).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''
  return `last commit ${when} (${repo.commitSha.slice(0, 7)})`
}

export default function GithubReposSettingsBlock() {
  const [state, setState] = useState<GithubReposStateOrch | null>(null)
  const [token, setToken] = useState('')
  const [name, setName] = useState('')
  const [branch, setBranch] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => { setState(await loadGithubReposOrch()) }, [])
  useEffect(() => { void load().catch((err: Error) => setError(err.message)) }, [load])

  const run = async (work: () => Promise<void>, done?: () => void) => {
    setBusy(true)
    setError(null)
    try {
      await work()
      done?.()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That did not work.')
    } finally {
      await load().catch(() => undefined)
      setBusy(false)
    }
  }

  const input = cn(SETTINGS_CONTROL_CLASS_BLOCK, 'min-w-0 flex-1')
  const saved = state?.token.saved ?? false

  return (
    <SettingsGroupBlock
      heading="GitHub repos"
      description="Code repos this device reads from GitHub, so records can open their code and runs here. Records find a repo by its name."
      footnote="Read only, and only from api.github.com. Files show as text inside the app and nothing in them is ever run. Hidden files and likely secrets are never read or shown. The token stays on this device: it is not synced and not written to the vault. Use a fine-grained token with read-only Contents access to just these repos."
    >
      <SettingsRowBlock
        stacked
        label="Access token"
        description={saved ? `A token is saved${state?.token.hint ? ` (${state.token.hint})` : ''}. Removing it also deletes what was downloaded.` : 'Paste a GitHub token that can read the repos.'}
      >
        <div className="flex items-center gap-2">
          <input
            type="password"
            aria-label="GitHub access token"
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            placeholder={saved ? 'Paste a new token to replace it' : 'github_pat_…'}
            value={token}
            onChange={event => setToken(event.target.value)}
            className={input}
          />
          <Button size="sm" disabled={busy || !token.trim()} onClick={() => { void run(() => saveGithubTokenOrch(token), () => setToken('')) }}>Save</Button>
          {saved && <Button size="sm" variant="ghost" disabled={busy} onClick={() => { void run(clearGithubTokenOrch) }}>Remove</Button>}
        </div>
      </SettingsRowBlock>
      {state?.repos.map(repo => (
        <SettingsRowBlock
          key={repo.id}
          label={`${repo.owner}/${repo.repo}`}
          description={`${repo.branch} · ${held(repo)}${repo.problem ? ` · ${repo.problem}` : ''}`}
          control={(
            <div className="flex shrink-0 items-center gap-1">
              <Button size="sm" variant="ghost" disabled={busy || !saved} onClick={() => { void run(() => refreshGithubRepoOrch(repo.id)) }}>Check now</Button>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => { void run(() => removeGithubRepoOrch(repo.id)) }}>Remove</Button>
            </div>
          )}
        />
      ))}
      <SettingsRowBlock
        stacked
        label="Add a repo"
        description={error ? <span className="text-red-600 dark:text-red-400">{error}</span> : 'Its owner and name. Leave the branch empty for the default one.'}
      >
        <div className="flex flex-wrap items-center gap-2">
          <input
            aria-label="Repo, as owner/name"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            placeholder="owner/name"
            value={name}
            onChange={event => setName(event.target.value)}
            className={input}
          />
          <input
            aria-label="Branch"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            placeholder="branch (optional)"
            value={branch}
            onChange={event => setBranch(event.target.value)}
            className={cn(SETTINGS_CONTROL_CLASS_BLOCK, 'w-40')}
          />
          <Button size="sm" disabled={busy || !saved || !name.trim()} onClick={() => { void run(() => addGithubRepoOrch(name, branch), () => { setName(''); setBranch('') }) }}>
            {busy ? 'Working…' : 'Add'}
          </Button>
        </div>
      </SettingsRowBlock>
    </SettingsGroupBlock>
  )
}
