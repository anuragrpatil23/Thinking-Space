import { useCallback, useEffect, useRef, useState } from 'react'
import { InlineEditorBlock, preloadInlineEditorBlock, type InlineEditorBlockHandle } from '@/components/lego_blocks/units/ui/InlineEditorBlock'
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

// Settings for code repos read from GitHub: always on the iPad, and on the
// desktop when a linked folder cannot be reached. The desktop finds the repos
// itself from its linked code folders and shares the list, so here a person
// mostly pastes a token, once per device.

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
  // Which row the last failure belongs to; null is the add-a-repo row.
  const [errorAt, setErrorAt] = useState<string | null>(null)

  const load = useCallback(async () => { setState(await loadGithubReposOrch()) }, [])
  useEffect(() => { void load().catch((err: Error) => setError(err.message)) }, [load])

  const run = async (work: () => Promise<void>, done?: () => void, at: string | null = null) => {
    setBusy(true)
    setError(null)
    setErrorAt(at)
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
      heading="GitHub repos" scope="everywhere"
      description={state?.desktop
        ? 'The GitHub repos your linked code folders were cloned from. A folder on this Mac is always read first. GitHub stands in when its drive is not mounted, and is how your other devices read the same code.'
        : 'Code repos this device reads from GitHub, so records can open their code and runs here. Repos linked as folders on your Mac appear on their own.'}
      footnote="Read only, and only from api.github.com. Files show as text inside the app and nothing in them is ever run. Hidden files and likely secrets are never read or shown. The list of repos is shared between your devices. The token is not: each device keeps its own, and it is never written to the vault. Use a fine-grained token with read-only Contents access to just these repos. One exception to read only: if you keep conversations in a repo of your own called threads, give the token Issues read and write there, and a tab can post in it."
    >
      <SettingsRowBlock
        stacked
        label="Access token"
        description={error && errorAt === 'token'
          ? <span className="text-destructive">{error}</span>
          : saved ? `A token is saved${state?.token.hint ? ` (${state.token.hint})` : ''}. Removing it also deletes what was downloaded.` : 'Paste a GitHub token that can read the repos.'}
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
          <Button size="sm" disabled={busy || !token.trim()} onClick={() => { void run(() => saveGithubTokenOrch(token), () => setToken(''), 'token') }}>Save</Button>
          {saved && <Button size="sm" variant="ghost" disabled={busy} onClick={() => { void run(clearGithubTokenOrch, undefined, 'token') }}>Remove</Button>}
        </div>
      </SettingsRowBlock>
      {state?.repos.map(repo => (
        <SettingsRowBlock
          key={repo.id}
          label={`${repo.owner}/${repo.repo}`}
          description={(
            <>
              {`${repo.branch} · ${repo.auto ? 'from a linked folder on your Mac' : 'added by hand'} · ${held(repo)}${repo.problem ? ` · ${repo.problem}` : ''}`}
              {error && errorAt === repo.id && <span className="block text-destructive">{error}</span>}
            </>
          )}
          control={(
            <div className="flex shrink-0 items-center gap-1">
              <Button size="sm" variant="ghost" disabled={busy || !saved} onClick={() => { void run(() => refreshGithubRepoOrch(repo.id), undefined, repo.id) }}>Check now</Button>
              {!repo.auto && <Button size="sm" variant="ghost" disabled={busy} onClick={() => { void run(() => removeGithubRepoOrch(repo.id), undefined, repo.id) }}>Remove</Button>}
            </div>
          )}
        />
      ))}
      <SettingsRowBlock
        stacked
        label="Add another repo"
        description={error && errorAt === null ? <span className="text-destructive">{error}</span> : 'For a repo that is not a linked folder on your Mac. Its owner and name; leave the branch empty for the default one.'}
      >
        <div className="flex flex-wrap items-center gap-2">
          <RepoTextFieldBlock ariaLabel="Repo, as owner/name" placeholder="owner/name" value={name} onChange={setName} className="min-w-0 flex-1" />
          <RepoTextFieldBlock ariaLabel="Branch" placeholder="branch (optional)" value={branch} onChange={setBranch} className="w-40" />
          <Button size="sm" disabled={busy || !saved || !name.trim()} onClick={() => { void run(() => addGithubRepoOrch(name, branch), () => { setName(''); setBranch('') }) }}>
            {busy ? 'Working…' : 'Add'}
          </Button>
        </div>
      </SettingsRowBlock>
    </SettingsGroupBlock>
  )
}

/** One line of plain text in this page's settings box. */
function RepoTextFieldBlock({ value, onChange, placeholder, ariaLabel, className }: {
  value: string
  onChange: (next: string) => void
  placeholder: string
  ariaLabel: string
  className?: string
}) {
  const editorRef = useRef<InlineEditorBlockHandle | null>(null)
  useEffect(() => { preloadInlineEditorBlock() }, [])
  return (
    <div
      onMouseDown={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); editorRef.current?.focus() } }}
      className={cn(SETTINGS_CONTROL_CLASS_BLOCK, 'flex items-center focus-within:border-ring', className)}
    >
      <InlineEditorBlock
        ref={editorRef}
        className="min-w-0 flex-1 overflow-hidden"
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        ariaLabel={ariaLabel}
        markdown={false}
      />
    </div>
  )
}
