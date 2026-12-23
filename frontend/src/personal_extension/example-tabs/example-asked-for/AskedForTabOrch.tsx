import { useState } from 'react'
import { Inbox, List, Megaphone, MessageSquarePlus } from 'lucide-react'
import {
  DataStateBlock, EmptyStateBlock, InitialMarkBlock, TabPageBlock, TabWorkspaceBlock, useTabPlaceBlock,
  type WorkspaceNavSectionBlock,
} from '@/components/kit/UIKit'
import { useTabSettingsBlock } from '@/components/kit/DataKit'
import { TabSyncLineBlock } from '@/components/kit/ServiceKit'
import AddHeardPanelBlock from './AddPanelsBlock'
import { useAskingBlock } from './askingBlock'
import { CONNECT, TAB, type Request, type Voice } from './askedBlock'
import askedSync from './askedSyncOrch'
import RequestPageBlock from './RequestPageBlock'
import RequestsPageBlock from './RequestsPageBlock'
import ShippedPageBlock from './ShippedPageBlock'
import { askersOf } from './tellingBlock'
import ToFilePageBlock from './ToFilePageBlock'

// ─────────────────────────────────────────────────────────────────────────────
// EXAMPLE: Asked for, for anyone who makes something other people use.
//
// Every time somebody asks for something, their own words are kept. The day it ships, the tab
// says who asked, starting with whoever left over it, and has a reply ready that quotes them.
// It cannot send mail, on purpose: the person copies the reply and sends it themselves.
// ─────────────────────────────────────────────────────────────────────────────

type Place = { view: 'shipped'; id?: string; voice?: string } | { view: 'requests' | 'file' } | { view: 'request'; id: string }

export default function AskedForTabOrch() {
  const asking = useAskingBlock()
  const [place, setPlace] = useTabPlaceBlock<Place>(TAB, { view: 'shipped' })
  const [adding, setAdding] = useState<{ voice?: Voice; about?: string } | null>(null)
  const [connect] = useTabSettingsBlock(TAB, CONNECT)
  const { requests, voices, waiting, shipped } = asking

  const request = place.view === 'request' ? requests.find(entry => entry.id === place.id) : undefined
  const latest = shipped.find(entry => entry.waiting.length > 0) ?? shipped[0]
  const news = place.view === 'shipped' ? shipped.find(entry => entry.request.id === place.id) ?? latest : undefined
  const open = (entry: Request) => setPlace(entry.state === 'shipped' && shipped.some(({ request: { id } }) => id === entry.id) ? { view: 'shipped', id: entry.id } : { view: 'request', id: entry.id })
  const count = (entry: Request) => askersOf(entry.id, voices).length

  const group = (id: string, label: string, state: Request['state']): WorkspaceNavSectionBlock[] => {
    const inIt = requests.filter(entry => entry.state === state).sort((a, b) => count(b) - count(a))
    return inIt.length === 0 ? [] : [{
      id, label,
      items: inIt.map(entry => ({ id: entry.id, label: entry.title, leading: <InitialMarkBlock name={entry.title} />, trailing: String(count(entry)), active: request?.id === entry.id, onSelect: () => setPlace({ view: 'request', id: entry.id }) })),
    }]
  }
  const sections: WorkspaceNavSectionBlock[] = [
    {
      id: 'views', label: 'What people want',
      items: [
        ...(latest ? [{ id: 'shipped', label: 'Just shipped', icon: Megaphone, trailing: latest.waiting.length || undefined, active: place.view === 'shipped', onSelect: () => setPlace({ view: 'shipped' }) }] : []),
        { id: 'requests', label: 'Requests', icon: List, trailing: String(asking.heard.length), active: place.view === 'requests', onSelect: () => setPlace({ view: 'requests' }) },
        { id: 'file', label: 'To file', icon: Inbox, trailing: waiting.length || undefined, active: place.view === 'file', onSelect: () => setPlace({ view: 'file' }) },
      ],
    },
    ...group('building', 'Being built', 'building'),
    ...group('open', 'Not decided', 'open'),
    ...group('not-now', 'Not now', 'not-now'),
    ...(shipped.length ? [{ id: 'done', label: 'Shipped', items: shipped.map(entry => ({ id: `done-${entry.request.id}`, label: entry.request.title, leading: <InitialMarkBlock name={entry.request.title} />, trailing: String(entry.waiting.length + entry.told.length), active: request?.id === entry.request.id, onSelect: () => setPlace({ view: 'request', id: entry.request.id }) })) }] : []),
  ]

  const page = () => {
    if (requests.length === 0 && voices.length === 0) {
      return (
        <TabPageBlock title="Requests" description="What people asked for, counted by person, in their own words.">
          <EmptyStateBlock icon={Megaphone} title="Nobody has asked for anything yet" description="Add the next thing somebody asks for, in their words. The day you ship it, this tab tells you whom to write to." action={{ label: 'Add what you heard', icon: MessageSquarePlus, onClick: () => setAdding({}) }} />
        </TabPageBlock>
      )
    }
    if (request) return <RequestPageBlock key={request.id} asking={asking} request={request} onAdd={() => setAdding({ about: request.id })} onShipped={() => setPlace({ view: 'shipped', id: request.id })} />
    if (place.view === 'file') return <ToFilePageBlock asking={asking} onNewRequest={voice => setAdding({ voice })} />
    if (news) return <ShippedPageBlock key={news.request.id} asking={asking} request={news.request} picked={place.view === 'shipped' ? place.voice ?? null : null} onPick={voice => setPlace({ view: 'shipped', id: news.request.id, ...(voice ? { voice } : {}) })} />
    return <RequestsPageBlock asking={asking} onOpen={open} onAdd={() => setAdding({})} />
  }

  return (
    <TabWorkspaceBlock
      tab={TAB}
      title="Asked for"
      sections={requests.length > 0 || voices.length > 0 ? sections : []}
      sidebarFooter={connect.repo || connect.mail ? <TabSyncLineBlock sync={askedSync} /> : <p className="px-3 py-2 text-caption text-muted-foreground">Mail and GitHub are not connected</p>}
    >
      {asking.status !== 'ready' || asking.unreadable.length > 0
        ? <DataStateBlock status={asking.status} error={asking.error} onRetry={() => void asking.reload()} unreadable={asking.unreadable} isEmpty={false} empty={null}>{page()}</DataStateBlock>
        : page()}
      {adding && <AddHeardPanelBlock key={adding.voice?.id ?? adding.about ?? 'new'} asking={asking} startsWith={adding.voice} about={adding.about} onClose={() => setAdding(null)} onAdded={(id) => { setAdding(null); setPlace({ view: 'request', id }) }} />}
    </TabWorkspaceBlock>
  )
}
