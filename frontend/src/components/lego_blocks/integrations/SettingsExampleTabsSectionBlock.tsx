import { useState } from 'react'
import { useHref, useNavigate } from 'react-router-dom'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { DialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'
import { WorkspacePanelBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { SETTINGS_PANE_WIDTH_BLOCK } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { EXAMPLE_TABS_BLOCK } from '@/components/lego_blocks/units/personalTabsBlock'
import { personalTabRouteBlock, type PersonalTabManifestBlock } from '@/components/lego_blocks/units/personalTabManifestBlock'
import { useDarkModeClassBlock } from '@/components/lego_blocks/hooks/shared/useDarkModeClassBlock'
import type { ExampleTabBlock } from '@/services/lego_blocks/units/exampleTabBlock'
import { shownExampleTabsBlock } from '@/services/lego_blocks/units/exampleTabsShownBlock'
import { formatTabCountBlock } from '@/services/lego_blocks/units/tabFormatBlock'
import { showTabErrorNoticeBlock, showTabNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import { readExampleFilesOrch, removeExampleTabOrch, tryExampleTabOrch, type ExampleFilesStateOrch } from '@/services/orchestrators/exampleTabsOrch'
import { copyTabTextOrch } from '@/services/orchestrators/tabServicesOrch'

// Settings ▸ Your tabs ▸ Example tabs: a card for each example the app ships with. Try it puts the
// tab on the side rail with made-up files in a folder of its own; Remove takes it off again, and
// asks about the files. The last card is how to have a tab of one's own built.

/** Each example's own pictures, taken from the tab itself: `picture.webp`, `picture-dark.webp`. */
const PICTURES = import.meta.glob<string>('../../../personal_extension/example-tabs/*/picture*.webp', { eager: true, query: '?url', import: 'default' })
const pictureOf = (id: string, dark: boolean) => Object.entries(PICTURES).find(([path]) => path.endsWith(`/${id}/picture${dark ? '-dark' : ''}.webp`))?.[1]

const REPOSITORY = 'https://github.com/anuragrpatil23/Thinking-Space'
const REQUEST = `Clone ${REPOSITORY} (a plain clone, not a fork), read CLAUDE.md, and build me a personal tab for `

type Example = PersonalTabManifestBlock & { example: ExampleTabBlock }

export function SettingsExampleTabsSectionBlock() {
  const { hostRef, isDark } = useDarkModeClassBlock<HTMLDivElement>()
  const [removing, setRemoving] = useState<{ tab: Example; files: ExampleFilesStateOrch } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const home = useHref('/')
  const navigate = useNavigate()
  const shown = shownExampleTabsBlock()

  // The rail's tabs are put together when the app loads, so it loads again, at the right place.
  // The address is changed without the router, which does not know the new tab yet.
  const reloadAt = (route: string) => {
    window.history.replaceState(null, '', `${home.replace(/\/$/, '')}${route}`)
    window.location.reload()
  }
  const run = async (tab: Example, what: string, work: () => Promise<void>) => {
    setBusy(tab.id)
    try {
      await work()
    } catch (error) {
      showTabErrorNoticeBlock(what, error)
    } finally {
      setBusy(null)
    }
  }
  const tryIt = (tab: Example) => run(tab, `Could not set up ${tab.label}`, async () => {
    await tryExampleTabOrch(tab.id, tab.example)
    reloadAt(personalTabRouteBlock(tab.id))
  })
  const ask = (tab: Example) => run(tab, `Could not look at the files of ${tab.label}`, async () => {
    const files = await readExampleFilesOrch(tab.example)
    if (files.untouched.length > 0) setRemoving({ tab, files })
    else await remove(tab, false)
  })
  const remove = (tab: Example, withFiles: boolean) => run(tab, `Could not remove ${tab.label}`, async () => {
    setRemoving(null)
    await removeExampleTabOrch(tab.id, tab.example, withFiles)
    reloadAt('/settings?tab=example_tabs')
  })

  return (
    <div ref={hostRef} className={`${SETTINGS_PANE_WIDTH_BLOCK} flex flex-col gap-4`}>
      {(EXAMPLE_TABS_BLOCK as Example[]).map((tab) => {
        const isShown = shown.includes(tab.id)
        const picture = pictureOf(tab.id, isDark)
        return (
          <WorkspacePanelBlock key={tab.id} className="overflow-hidden">
            {picture && <img src={picture} alt={`The ${tab.label} tab, on its made-up files`} loading="lazy" width={1060} height={639} className="block h-auto w-full border-b border-border" />}
            <div className="flex items-start gap-4 p-4 max-sm:flex-col max-sm:gap-3">
              <div className="min-w-0 flex-1">
                <h2 className="flex items-center gap-2 text-lead font-semibold" data-settings-label={tab.label}>{tab.icon && <tab.icon className="h-4 w-4 text-muted-foreground" />}{tab.label}</h2>
                <p className="mt-1 text-body leading-relaxed text-muted-foreground">{tab.example.who}</p>
                <h3 className="mt-3 text-label font-medium text-foreground">What it uses</h3>
                <dl className="mt-1.5 space-y-1.5">
                  {tab.example.uses.map(use => (
                    <div key={use.what} className="text-body leading-relaxed">
                      <dt className="inline font-medium text-foreground">{use.what}. </dt>
                      <dd className="inline text-muted-foreground">{use.how}</dd>
                    </div>
                  ))}
                </dl>
                {isShown && <p className="mt-1.5 text-label text-muted-foreground">On your side rail. Its files are in {tab.example.folder}.</p>}
              </div>
              <div className="flex shrink-0 gap-2">
                {isShown
                  ? (
                    <>
                      <Button type="button" size="sm" variant="ghost" disabled={busy !== null} aria-label={`Remove ${tab.label}`} onClick={() => void ask(tab)}>Remove</Button>
                      <Button type="button" size="sm" variant="secondary" aria-label={`Open ${tab.label}`} onClick={() => navigate(personalTabRouteBlock(tab.id))}>Open</Button>
                    </>
                  )
                  : <Button type="button" size="sm" disabled={busy !== null} aria-label={`Try ${tab.label}`} onClick={() => void tryIt(tab)}>{busy === tab.id ? 'Setting it up…' : 'Try it'}</Button>}
              </div>
            </div>
          </WorkspacePanelBlock>
        )
      })}
      <WorkspacePanelBlock className="flex items-start gap-4 p-4 max-sm:flex-col max-sm:gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-lead font-semibold" data-settings-label="Build your own">Build your own</h2>
          <p className="mt-1 text-body leading-relaxed text-muted-foreground">Tell an AI agent what you need, such as Claude Code or Codex. It builds the tab in your own copy of the app, and your data stays as files in your folder.</p>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button asChild size="sm" variant="ghost"><a href={`${REPOSITORY}/blob/main/docs/personal-tabs/README.md`} target="_blank" rel="noreferrer">Read the guide</a></Button>
          <Button type="button" size="sm" variant="secondary" onClick={() => void copyTabTextOrch(REQUEST).then(() => showTabNoticeBlock({ text: 'Copied. Paste it to your agent and finish the sentence.' }))}>Copy the request</Button>
        </div>
      </WorkspacePanelBlock>
      {removing && <RemoveDialogBlock tab={removing.tab} files={removing.files} onClose={() => setRemoving(null)} onRemove={withFiles => void remove(removing.tab, withFiles)} />}
    </div>
  )
}

/** Says which files go and which stay before anything is deleted. */
function RemoveDialogBlock({ tab, files, onClose, onRemove }: { tab: Example; files: ExampleFilesStateOrch; onClose: () => void; onRemove: (withFiles: boolean) => void }) {
  const names = files.changed.slice(0, 3).map(path => path.slice(tab.example.folder.length + 1))
  return (
    <DialogBlock
      title={`Remove ${tab.label}?`}
      onClose={onClose}
      footer={(
        <>
          <Button type="button" size="sm" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="button" size="sm" variant="outline" onClick={() => onRemove(false)}>Keep the files</Button>
          <Button type="button" size="sm" className="bg-destructive text-destructive-foreground hover:bg-destructive-vivid/90" onClick={() => onRemove(true)}>Delete {formatTabCountBlock(files.untouched.length, 'made-up file')}</Button>
        </>
      )}
    >
      <p className="text-body leading-relaxed">The tab leaves your side rail either way. Its {formatTabCountBlock(files.untouched.length, 'made-up file')} in {tab.example.folder} can go with it.</p>
      <p className="text-body leading-relaxed text-muted-foreground">
        {files.changed.length > 0
          ? `Anything you wrote stays: ${formatTabCountBlock(files.changed.length, 'file')} you changed (${names.join(', ')}${files.changed.length > names.length ? ' and more' : ''}), and any you added.`
          : 'Any file you added there stays.'}
      </p>
    </DialogBlock>
  )
}
