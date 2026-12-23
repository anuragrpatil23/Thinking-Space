import { useState } from 'react'
import { MessageSquare } from 'lucide-react'
import {
  APP_ICONS, ChipBadgeBlock, ComposerBlock, ConversationBlock, ConversationRowBlock, ListGroupBlock, ListRowBlock, OpeningPictureBlock, PageHeaderBlock, TabSectionBlock,
  WorkspacePanelBlock, showTabNoticeBlock, type ConversationItemBlock, type ConversationWhoBlock,
} from '@/components/kit/UIKit'

// A conversation: three made-up neighbours and a bench. The page holds the messages and says what sending does.

const YOU: ConversationWhoBlock = { name: 'You', isSelf: true }
const MIRA: ConversationWhoBlock = { name: 'Mira', place: 0, lamp: { tone: 'good', label: 'Here now' }, onOpen: () => { showTabNoticeBlock({ text: 'Opened Mira' }) }, openTitle: 'Show Mira' }
const TOMAS: ConversationWhoBlock = { name: 'Tomas', place: 1 }

const ago = (days: number, hour: number, minute: number) => {
  const date = new Date()
  date.setDate(date.getDate() - days)
  date.setHours(hour, minute, 0, 0)
  return date.toISOString()
}

const SKETCH = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="560" height="220"><rect width="560" height="220" fill="#e8efe6"/><path d="M90 110h380v18H90zM120 128h18v52h-18zM422 128h18v52h-18zM90 58h380v16H90z" fill="#7a6248"/></svg>')}`

const EARLIER: ConversationItemBlock[] = [
  { kind: 'post', id: 'e1', at: ago(9, 17, 2), who: TOMAS, text: 'The old bench is past saving. Two of the legs are soft.' },
  { kind: 'post', id: 'e2', at: ago(9, 17, 40), who: YOU, text: 'Then a new one. Does anybody have wood left?' },
]

const LATELY: ConversationItemBlock[] = [
  { kind: 'quiet', id: 'joined', at: ago(2, 9, 0), text: <><span className="font-semibold">Mira</span> joined</> },
  { kind: 'post', id: 'm1', at: ago(2, 9, 12), who: MIRA, text: 'I have planks for it:\n\n- **Larch**, 2 m, four of them\n- Oak, 1.2 m, one\n\nThe larch lasts longer outside.' },
  { kind: 'post', id: 'm2', at: ago(2, 9, 14), who: MIRA, text: 'This is how I would build it.', under: <OpeningPictureBlock pictureKey="bench" title="bench.svg" alt="A bench with a back" read={async () => SKETCH} /> },
  { kind: 'post', id: 't1', at: ago(1, 18, 30), who: TOMAS, text: 'Looks good. I can cut the planks on Saturday.', place: 'by mail' },
  {
    kind: 'own',
    id: 'plan',
    at: ago(1, 18, 45),
    content: (
      <ConversationRowBlock className="py-1.5" mark={<APP_ICONS.note className="mt-3.5 h-4 w-4 text-muted-foreground" />}>
        <WorkspacePanelBlock className="px-4 py-3" onClick={() => { showTabNoticeBlock({ text: 'Opened the plan' }) }}>
          <span className="block text-title font-semibold">The plan for the bench</span>
          <span className="block text-reading text-muted-foreground">Cut on Saturday, put together on Sunday</span>
        </WorkspacePanelBlock>
      </ConversationRowBlock>
    ),
  },
  { kind: 'post', id: 'm3', at: ago(0, 0, 5), who: MIRA, text: 'With a back, or without one?', label: <ChipBadgeBlock tone="warning">Asks you</ChipBadgeBlock> },
]

export default function TalkViewBlock() {
  const [items, setItems] = useState(LATELY)
  const [hasEarlier, setHasEarlier] = useState(true)
  const [draft, setDraft] = useState('')
  const [view, setView] = useState('talk')
  const send = (text: string) => {
    setItems(before => [...before, { kind: 'post', id: `mine-${before.length}`, at: new Date().toISOString(), who: YOU, text }])
    setDraft('')
  }
  return (
    <TabSectionBlock title="A conversation">
      <p className="max-w-[80ch] text-label text-muted-foreground">PageHeaderBlock, ConversationBlock, ConversationRowBlock. What it is and its two views, then who, when and what, a line between messages, each day once. It stays at the newest unless you scroll up. Write something, or show the earlier messages.</p>
      <WorkspacePanelBlock className="h-[640px] overflow-hidden">
        <div className="flex h-full flex-col">
          <PageHeaderBlock
            title="A new bench for the corner by the wall"
            path="Garden"
            label={<ChipBadgeBlock tone="warning">Waiting for you</ChipBadgeBlock>}
            actions={[
              { key: 'done', label: 'Mark as settled', icon: APP_ICONS.done, onClick: () => { showTabNoticeBlock({ text: 'Settled' }) } },
              { key: 'share', label: 'Share', icon: APP_ICONS.share, onClick: () => { showTabNoticeBlock({ text: 'Shared' }) } },
            ]}
            tabs={{ ariaLabel: 'Views of the bench', value: view, onChange: setView, items: [{ id: 'talk', label: 'Conversation', icon: MessageSquare }, { id: 'files', label: 'Files', icon: APP_ICONS.file, count: 1 }] }}
          />
          {view === 'files' ? <div className="p-5"><ListGroupBlock><ListRowBlock title="bench.svg" subtitle="Mira" /></ListGroupBlock></div> : (
            <div className="min-h-0 flex-1">
              <ConversationBlock
                days
                items={items}
                earlier={hasEarlier ? { label: 'Show 2 earlier messages', onShow: () => { setItems(before => [...EARLIER, ...before]); setHasEarlier(false) } } : null}
                answer={<ComposerBlock value={draft} onChange={setDraft} onSend={send} sendOn="enter" placeholder="Reply…" rows={1} textSize="reading" />}
              />
            </div>
          )}
        </div>
      </WorkspacePanelBlock>
    </TabSectionBlock>
  )
}
