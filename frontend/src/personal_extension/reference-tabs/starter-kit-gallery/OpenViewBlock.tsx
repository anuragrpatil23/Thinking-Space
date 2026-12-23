import { useState } from 'react'
import { Info, Sprout } from 'lucide-react'
import {
  BOARD_FILL_BLOCK,
  BOARD_HAND_FONT_STYLE_BLOCK,
  BOARD_HAND_ORANGE_BLOCK,
  BOARD_SERIF_STYLE_BLOCK,
  Button,
  IconButtonBlock,
  InitialMarkBlock,
  PathBlock,
  TabSectionBlock,
  TextLinkBlock,
  TileBlock,
  WorkspacePanelBlock,
  boardPastelBlock,
  cn,
  openTabUndoBlock,
  showTabNoticeBlock,
} from '@/components/kit'

// Words, tiles and a path that lead somewhere, who speaks, undo before something is sent, a board's colours.

const say = (text: string) => () => { showTabNoticeBlock({ text }) }
const BEDS = ['South bed', 'North bed', 'Pots by the door']
const FILLS = ['sky', 'mint', 'amber', 'pink', 'lavender'] as const

export default function OpenViewBlock() {
  const [asked, setAsked] = useState('Not sent')
  const [open, setOpen] = useState('South bed')
  const send = async () => {
    setAsked('Waiting')
    const { goesOn } = openTabUndoBlock('Sent to the neighbours')
    setAsked(await goesOn ? 'Sent' : 'Not sent')
  }
  return (
    <>
      <TabSectionBlock title="Words that lead somewhere">
        <p className="max-w-[80ch] text-label text-muted-foreground">TextLinkBlock. As plain as the words around it; under the pointer it takes the link colour. The second keeps a line.</p>
        <WorkspacePanelBlock className="p-4 text-reading">
          The basil moved to the <TextLinkBlock className="font-medium" onClick={say('Opened South bed')}>South bed</TextLinkBlock> in May. “Always” is too strong: <TextLinkBlock marked onClick={say('Copied')}>copy it as “often”</TextLinkBlock>
        </WorkspacePanelBlock>
      </TabSectionBlock>

      <TabSectionBlock title="Tiles">
        <p className="max-w-[80ch] text-label text-muted-foreground">TileBlock. Things side by side, each pressed. The ground says how one stands; a line for one put away, dashes for an empty place.</p>
        <div className="flex flex-wrap gap-2">
          <TileBlock title="South bed" detail="Tomatoes and peppers" trailing="2 days ago" onClick={say('South bed')} />
          <TileBlock ground="good" title="North bed" detail="Being watered" onClick={say('North bed')} after={<IconButtonBlock icon={Info} label="About North bed" onClick={say('About it')} />} />
          <TileBlock ground="warn" title="Pots by the door" detail="Dry, they need you" trailing="6 days ago" onClick={say('Pots')} />
          <TileBlock ground="line" title="Greenhouse" detail="Put away for the winter" onClick={say('Greenhouse')} />
          <TileBlock ground="dashed" title="Corner by the wall" trailing="empty" onClick={say('Corner')} />
        </div>
        <div className="flex flex-wrap gap-2">
          {BEDS.map((bed, at) => <TileBlock key={bed} size="sm" pressed={bed === open} title={bed} detail={bed === open ? 'shown' : undefined} trailing={at + 2} onClick={() => setOpen(bed)} />)}
          <TileBlock size="sm" ground="warn" title="Seeds to order" detail="before Friday" onClick={say('Seeds')} />
        </div>
      </TabSectionBlock>

      <TabSectionBlock title="The way back up">
        <p className="max-w-[80ch] text-label text-muted-foreground">PathBlock, in place of a title and small above one.</p>
        <PathBlock size="title" steps={[{ key: 'garden', label: 'Garden', icon: Sprout, keep: true, onOpen: say('Garden') }, { key: 'south', label: 'South bed', onOpen: say('South bed') }, { key: 'tomato', label: 'Tomatoes', detail: '#12' }]} />
        <PathBlock steps={[{ key: 'garden', label: 'Garden', keep: true, onOpen: say('Garden') }, { key: 'south', label: 'South bed', onOpen: say('South bed') }]} />
      </TabSectionBlock>

      <TabSectionBlock title="Marks">
        <p className="max-w-[80ch] text-label text-muted-foreground">InitialMarkBlock. A thing is round and soft; who speaks is square and strong, with a dot while at work or waiting; the person themself is the dark one.</p>
        <div className="flex flex-wrap items-center gap-3">
          {BEDS.map(bed => <InitialMarkBlock key={bed} name={bed} size={22} />)}
          <span className="w-3" />
          <InitialMarkBlock kind="self" name="You" size={36} />
          <InitialMarkBlock kind="speaker" name="Rose garden" place={0} size={36} lamp={{ tone: 'good', label: 'At work now' }} />
          <InitialMarkBlock kind="speaker" name="Water plan" place={1} size={36} lamp={{ tone: 'warn', label: 'Waiting for you' }} />
          <InitialMarkBlock kind="speaker" name="Compost" place={2} size={36} />
          <InitialMarkBlock kind="speaker" name="Seed list" place={3} size={20} />
          <InitialMarkBlock kind="speaker" name="Bird box" place={4} size={20} />
        </div>
      </TabSectionBlock>

      <TabSectionBlock title="Undo before it is sent">
        <p className="max-w-[80ch] text-label text-muted-foreground">openTabUndoBlock. For what cannot be taken back: it waits eight seconds, with Undo in the message below.</p>
        <div className="flex items-center gap-3"><Button variant="outline" onClick={() => void send()}>Send the plan</Button><span className="text-body text-muted-foreground">{asked}</span></div>
      </TabSectionBlock>

      <TabSectionBlock title="A board’s colours and lettering">
        <p className="max-w-[80ch] text-label text-muted-foreground">BOARD_FILL_BLOCK, boardPastelBlock, the handwriting and the letter face. For a board of your own; cn joins class names.</p>
        <div className="flex flex-wrap items-center gap-2">
          {FILLS.map(fill => <span key={fill} style={BOARD_SERIF_STYLE_BLOCK} className={cn('border px-4 py-3 text-reading', BOARD_FILL_BLOCK[fill])}>{fill}</span>)}
          <span className="ml-3 text-heading" style={{ ...BOARD_HAND_FONT_STYLE_BLOCK, color: BOARD_HAND_ORANGE_BLOCK }}>by the end of May</span>
          {BEDS.map(bed => <span key={bed} title={bed} className="h-3 w-3 rounded-full" style={{ background: boardPastelBlock(bed)[0] }} />)}
        </div>
      </TabSectionBlock>
    </>
  )
}
