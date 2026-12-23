import { appLocaleBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import { useCallback, useEffect, useState } from 'react'
import { DialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'
import { TextFieldBlock } from '@/components/lego_blocks/units/ui/FieldsBlock'
import { SettingsAddRowBlock } from '@/components/lego_blocks/units/SettingsRowPartsBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { SettingsGroupBlock, SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { SettingsSetInConnectionsRowBlock } from '@/components/lego_blocks/units/SettingsSetInConnectionsRowBlock'
import {
  addGithubRepoOrch,
  loadGithubReposOrch,
  refreshGithubRepoOrch,
  removeGithubRepoOrch,
  type GithubReposStateOrch,
} from '@/services/orchestrators/githubReposOrch'

// Settings for code repos read from GitHub: always on the iPad, and on the
// desktop when a linked folder cannot be reached. The desktop finds the repos
// itself from its linked code folders and shares the list, so here a person
// mostly checks the list; the token is entered in Settings ▸ Accounts, once per device.

const held = (repo: GithubReposStateOrch['repos'][number]) => {
  if (!repo.commitSha) return 'not read yet'
  const when = repo.committedAt ? new Date(repo.committedAt).toLocaleString(appLocaleBlock(), { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''
  return `last commit ${when} (${repo.commitSha.slice(0, 7)})`
}

export default function GithubReposSettingsBlock() {
  const [state, setState] = useState<GithubReposStateOrch | null>(null)
  const [name, setName] = useState('')
  const [branch, setBranch] = useState('')
  const [adding, setAdding] = useState(false)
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

  const saved = state?.token.saved ?? false

  return (
    <SettingsGroupBlock
      heading="GitHub repos"
      description={state?.desktop
        ? 'Where your code folders were cloned from. The folder on this Mac is read first; your other devices read GitHub.'
        : 'Code this device reads from GitHub. Folders linked on your Mac appear on their own.'}
      footnote="Read only: files show as text and nothing in them is ever run. Hidden files and likely secrets are left out. If you keep conversations in a repo of your own called threads, give the token Issues read and write there, and a tab can post in it."
    >
      {state && !saved && (
        <SettingsSetInConnectionsRowBlock label="GitHub token" description="Needed to read these repos." />
      )}
      {state?.repos.map(repo => (
        <SettingsRowBlock
          key={repo.id}
          label={`${repo.owner}/${repo.repo}`}
          description={(
            <>
              {`${repo.branch}${repo.auto ? '' : ', added by you'}, ${held(repo)}${repo.problem ? `. ${repo.problem}` : ''}`}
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
      <SettingsAddRowBlock label="Add a repo" disabled={!saved} onAdd={() => { setError(null); setErrorAt(null); setAdding(true) }} />
      {error && errorAt === null && !adding && <SettingsRowBlock label={<span className="text-destructive">{error}</span>} />}

      {adding && (
        <DialogBlock
          title="Add a repo"
          description="For code that is not a linked folder on your Mac."
          busy={busy}
          onClose={() => setAdding(false)}
          onSubmit={() => { if (name.trim()) void run(() => addGithubRepoOrch(name.trim(), branch.trim()), () => { setName(''); setBranch(''); setAdding(false) }) }}
          footer={(
            <>
              <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setAdding(false)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={busy || !name.trim()}>{busy ? 'Adding…' : 'Add'}</Button>
            </>
          )}
        >
          <TextFieldBlock label="Repo" value={name} onChange={setName} placeholder="owner/name" />
          <TextFieldBlock label="Branch" value={branch} onChange={setBranch} placeholder="Empty: the main one" />
          {error && errorAt === null && <p className="text-label text-destructive">{error}</p>}
        </DialogBlock>
      )}
    </SettingsGroupBlock>
  )
}
