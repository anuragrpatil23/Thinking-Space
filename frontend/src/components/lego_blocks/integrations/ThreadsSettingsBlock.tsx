import { useCallback, useEffect, useState } from 'react'
import { SettingsGroupBlock, SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { SettingsOpenRowBlock } from '@/components/lego_blocks/units/SettingsRowPartsBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { DialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'
import { CheckboxBlock, TagsFieldBlock, TextFieldBlock } from '@/components/lego_blocks/units/ui/FieldsBlock'
import { linkThreadsFolderOrch, threadsFolderStandingOrch } from '@/services/orchestrators/threadRoundsOrch'
import { isThreadsSettingsOfferedOrch, loadThreadsSettingsOrch, saveThreadsSettingsOrch, type ThreadsSettingsBlock as Choices } from '@/services/orchestrators/threadsSettingsOrch'

// Settings ▸ Projects ▸ Conversations on GitHub: the private repository a
// person and their AI sessions talk in, and the projects that stay off it.
// Main asks once more before a change that opens something up.

export default function ThreadsSettingsBlock() {
  const [saved, setSaved] = useState<Choices | null>(null)
  const [projects, setProjects] = useState<string[]>([])
  const [draft, setDraft] = useState<Choices | null>(null)
  /** Said outright, so that an empty list is never only one nobody looked at. */
  const [isNoneOff, setIsNoneOff] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** A copy of the repo on this Mac is linked; null where that is not known or not offered. */
  const [isLinked, setIsLinked] = useState<boolean | null>(null)
  const [linkProblem, setLinkProblem] = useState<string | null>(null)
  const isOffered = isThreadsSettingsOfferedOrch()

  const load = useCallback(async () => {
    const found = await loadThreadsSettingsOrch()
    setSaved(found.settings)
    setProjects(found.projects)
  }, [])
  useEffect(() => { if (isOffered) void load().catch((err: Error) => setError(err.message)) }, [isOffered, load])

  const lookForLink = useCallback(() => { void threadsFolderStandingOrch().then(standing => setIsLinked(standing?.isLinked ?? null), () => setIsLinked(null)) }, [])
  useEffect(lookForLink, [lookForLink, saved?.repo])

  if (!isOffered) return null

  const link = async () => {
    setLinkProblem(null)
    try { await linkThreadsFolderOrch() } catch (err) { setLinkProblem(err instanceof Error ? err.message : 'That folder could not be linked.') }
    lookForLink()
  }

  const open = () => {
    if (!saved) return
    setError(null)
    setIsNoneOff(saved.keepOff?.length === 0)
    setDraft(saved)
  }
  const change = (part: Partial<Choices>) => setDraft(now => now && { ...now, ...part })
  const off = draft?.keepOff ?? []
  const isReady = Boolean(draft?.repo.trim() && draft.person.trim() && (off.length > 0 || isNoneOff))

  const save = async () => {
    if (!draft || !isReady) return
    setBusy(true)
    setError(null)
    try {
      setSaved(await saveThreadsSettingsOrch({ ...draft, keepOff: off }))
      setDraft(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That could not be saved.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <SettingsGroupBlock heading="Conversations on GitHub" scope="device">
      <SettingsOpenRowBlock
        label="Threads repo"
        description={error && !draft ? error : saved?.repo ? `${saved.keepOff?.length ? `Never there: ${saved.keepOff.join(', ')}` : 'Every project may be there'}` : 'A private repo where you and your AI sessions talk'}
        value={saved?.repo || 'Not chosen'}
        onOpen={open}
      />
      {isLinked === false && (
        <SettingsRowBlock
          label="What sessions showed you"
          description={linkProblem ?? 'To see it in its topic, link the folder of the Threads repo on this Mac.'}
          control={<Button variant="outline" onClick={() => { void link() }}>Link folder…</Button>}
        />
      )}
      {draft && (
        <DialogBlock
          title="Conversations on GitHub"
          description="Topics and posts are kept as issues in a private repo of yours. Tabs read it with your GitHub token; sessions post in it as their own bot."
          busy={busy}
          onClose={() => setDraft(null)}
          onSubmit={() => { void save() }}
          footer={(
            <>
              <Button type="button" variant="outline" disabled={busy} onClick={() => setDraft(null)}>Cancel</Button>
              <Button type="submit" disabled={!busy && !isReady} busy={busy}>Save</Button>
            </>
          )}
        >
          <TextFieldBlock label="Threads repo" value={draft.repo} onChange={repo => change({ repo })} placeholder="owner/name" hint="It must be private." />
          <TextFieldBlock label="What sessions call you" value={draft.person} onChange={person => change({ person })} placeholder="Ada" hint="One word. A topic then says it is waiting for you by that name." />
          <TagsFieldBlock
            label="Projects that never go on GitHub"
            value={off}
            onChange={(keepOff) => { change({ keepOff }); if (keepOff.length) setIsNoneOff(false) }}
            suggestions={projects}
            placeholder="Add a project"
            hint="Sessions are refused when they try to post about one of these."
          />
          {off.length === 0 && <CheckboxBlock label="Every project may go there" checked={isNoneOff} onChange={setIsNoneOff} />}
          <TextFieldBlock label="Folder with the bot's key" value={draft.botFolder} onChange={botFolder => change({ botFolder })} hint="It holds app.json and key.pem, and stays on this computer." />
          {error && <p className="text-label text-destructive">{error}</p>}
        </DialogBlock>
      )}
    </SettingsGroupBlock>
  )
}
