import { useState } from 'react'
import { APP_ICONS, BannerBlock, ChipBadgeBlock, EmptyStateBlock, SelectFieldBlock, TabPageBlock, WorkspacePanelBlock, WorkspaceSegmentedBlock, copyTabTextOrch, showTabNoticeBlock, useOpenVaultFileBlock } from '@/components/kit'
import { claimFor, overclaimOf, quotedIn, sentencesOf, standingOf } from './evidenceBlock'
import type { Chapter } from './interviewsBlock'
import { ThemeNameBlock, VoicesBlock } from './quoteRowsBlock'
import type { Study } from './studyBlock'

// What is being written, read against the interviews. The chapter is a note like any other, written
// in the app's own editor; this page only reads it, and never changes a word of it.

const NOTHING = 'none'

export default function ChapterPageBlock({ study, chapter, onOpenTheme }: { study: Study; chapter: Chapter; onOpenTheme: (id: string) => void }) {
  const { everyone, people, themes, passages, claims, save } = study
  const openFile = useOpenVaultFileBlock()
  const [show, setShow] = useState<'all' | 'weak'>('all')
  const heading = /^#{1,6}\s+(.+)$/m.exec(chapter.body)?.[1]
  const sentences = sentencesOf(chapter.body).map((sentence, at) => {
    const claim = claimFor(sentence.text, chapter.id, claims)
    const theme = themes.find(entry => entry.id === claim?.theme)
    const standing = theme ? standingOf(theme.id, passages, people) : null
    return { ...sentence, at, claim, theme, standing, over: standing ? overclaimOf(sentence.text, standing) : null, gone: quotedIn(sentence.text, everyone).filter(person => person.consent !== 'given') }
  })
  const weak = sentences.filter(sentence => sentence.over || sentence.gone.length > 0)
  const shown = show === 'weak' ? weak : sentences

  const link = async (sentence: string, claimId: string | undefined, theme: string) => {
    if (claimId) await save.claims.update(claimId, { sentence, theme: theme === NOTHING ? '' : theme })
    else if (theme !== NOTHING) await save.claims.append({ chapter: chapter.id, sentence, theme })
  }
  const copy = async (sentence: string, word: string, truer: string) => {
    const at = sentence.indexOf(word)
    const small = at === 0 ? truer : truer.toLowerCase()
    await copyTabTextOrch(sentence.slice(0, at) + small + sentence.slice(at + word.length))
    showTabNoticeBlock({ text: 'Copied the sentence with the truer word', action: { label: 'Open the note', run: () => openFile(chapter.path) } })
  }

  return (
    <TabPageBlock
      title={chapter.title}
      description="Your draft, as it is in the note. Beside each sentence, who stands behind it."
      actions={[{ key: 'open', label: 'Write in the note', icon: APP_ICONS.note, primary: true, onClick: () => openFile(chapter.path) }]}
      toolbar={sentences.length > 0 ? <WorkspaceSegmentedBlock ariaLabel="Which sentences" value={show} onChange={setShow} options={[{ value: 'all', label: 'Every sentence', count: sentences.length }, { value: 'weak', label: 'To look at', count: weak.length }]} /> : undefined}
    >
      {sentences.length === 0 && <EmptyStateBlock title="Nothing written yet" description="Write in the note, and each sentence shows here with the people behind it." action={{ label: 'Write in the note', icon: APP_ICONS.note, onClick: () => openFile(chapter.path) }} />}
      {sentences.length > 0 && shown.length === 0 && <BannerBlock tone="good" title="Every sentence holds">No sentence claims more than its people said, and nobody who withdrew is quoted.</BannerBlock>}
      {shown.length > 0 && (
        <WorkspacePanelBlock className="px-6 py-5 max-sm:px-4">
          {heading && show === 'all' && <h2 className="mb-4 font-serif text-heading font-semibold">{heading}</h2>}
          <div className="flex flex-col gap-6">
            {shown.map(({ text, at, claim, theme, standing, over, gone }) => (
              <div key={at} className="grid gap-x-8 gap-y-2 lg:grid-cols-[minmax(0,1fr)_260px]">
                <p className="max-w-[68ch] font-serif text-section leading-relaxed">{over ? markWord(text, over.word) : text}</p>
                <div className="flex flex-col gap-1.5 text-label">
                  {gone.length > 0 && <div><ChipBadgeBlock color="red" className="normal-case">{gone.map(person => person.title).join(', ')} withdrew</ChipBadgeBlock><p className="mt-1 text-muted-foreground">These are their words. The sentence has to go.</p></div>}
                  {theme && standing && (
                    <>
                      <p className="font-medium">{standing.says.length} of {standing.of} say this{standing.opposite.length > 0 ? `, ${standing.opposite.length} the opposite` : ''}</p>
                      <VoicesBlock people={people} says={standing.says} opposite={standing.opposite} tone={theme.tone} />
                    </>
                  )}
                  {over && standing && (
                    <p className="text-warning">“{over.word}” is too strong. {over.truer === 'Nobody yet' ? 'Nobody said it yet.' : <>“{over.truer}” is true. <button type="button" /* kit-exception: two words inside a sentence that act */ className="font-medium underline underline-offset-2" onClick={() => void copy(text, over.word, over.truer)}>Copy it that way</button></>}</p>
                  )}
                  <div className="flex items-center gap-2">
                    <SelectFieldBlock
                      className="min-w-0 flex-1"
                      value={theme?.id ?? NOTHING}
                      onChange={next => void link(text, claim?.id, next)}
                      options={[{ value: NOTHING, label: 'No theme behind it' }, ...themes.map(entry => ({ value: entry.id, label: entry.title }))]}
                    />
                    {theme && <button type="button" /* kit-exception: the theme's name as a way to its page */ className="shrink-0 hover:text-info" onClick={() => onOpenTheme(theme.id)} aria-label={`Open ${theme.title}`}><ThemeNameBlock theme={{ ...theme, title: 'Open' }} /></button>}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </WorkspacePanelBlock>
      )}
    </TabPageBlock>
  )
}

function markWord(text: string, word: string) {
  const at = text.indexOf(word)
  if (at < 0) return text
  return <>{text.slice(0, at)}<mark className="rounded-[3px] bg-warning-vivid/25 text-inherit">{word}</mark>{text.slice(at + word.length)}</>
}
