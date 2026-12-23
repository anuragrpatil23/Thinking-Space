import { createContext, memo, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useVisibleIntervalBlock } from '@/components/lego_blocks/hooks/shared/useVisibleIntervalBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { InitialMarkBlock } from '@/components/lego_blocks/units/ui/CardGridBlock'
import MarkdownTextBlock from '@/components/lego_blocks/units/ui/MarkdownTextBlock'
import { TextLinkBlock } from '@/components/lego_blocks/units/ui/TextLinkBlock'
import { cn } from '@/lib/utils'
import { appLocaleBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import { conversationFlowBlock } from '@/services/lego_blocks/units/conversationFlowBlock'
import { formatTabDayFromNowBlock, formatTabDayTimeBlock, formatTabFullTimeBlock, formatTabTimeBlock, parseTabDayBlock, toTabDayBlock } from '@/services/lego_blocks/units/tabFormatBlock'

// A conversation: who said what, and when, with a place to answer. The page owns what is in it and what
// sending does; this owns how it reads and where it is scrolled to. A row is a mark at the left and the words
// beside it, as wide as the pane, and everything in a conversation stands on the same edges.

/** Who said something. */
export interface ConversationWhoBlock {
  /** Tells two people of one name apart; the name, when left out. */
  id?: string
  name: string
  /** The person using the app. */
  isSelf?: boolean
  /** Their number among those who spoke, from 0: it keeps the first ten colours apart. */
  place?: number
  /** A dot on their mark, and the words for it. */
  lamp?: { tone: 'good' | 'warn'; label: string } | null
  /** Drawn in place of the mark made from the name. 36 px. */
  mark?: ReactNode
  /** Makes the name a way to them. */
  onOpen?: () => void
  /** What a click on the name does, as its tooltip. */
  openTitle?: string
}

export interface ConversationPostContentBlock {
  id: string
  /** An ISO time. */
  at: string
  who: ConversationWhoBlock
  /** What was said, as markdown. */
  text?: string
  /** Words drawn by the page, in place of `text`. */
  words?: ReactNode
  /** What came with it, under the words: pictures, files. */
  under?: ReactNode
  /** A label after the time ("Asks you"). */
  label?: ReactNode
  /** Said before the time: "started this". */
  did?: string
  /** Where it was said, when that was not here: "by mail". */
  place?: string
}

export type ConversationItemBlock =
  /** Something somebody said. `startsAnew`: it keeps its name and time, whoever spoke before. */
  | ({ kind: 'post'; startsAnew?: boolean } & ConversationPostContentBlock)
  /** What is no message: "Mira joined". Its time is written after it. */
  | { kind: 'quiet'; id: string; at: string; text: ReactNode; under?: ReactNode }
  /** Drawn by the page, best in a ConversationRowBlock: a card, a list. */
  | { kind: 'own'; id: string; at: string; content: ReactNode }

/** The day it is. A time inside a conversation is drawn again when it changes, also one the page drew (`head`, a card). */
const TodayContext = createContext('')

/** When something was said, with its day unless that is today. `isInSentence`: words stand before it. `isUnderDay`: a heading over it has the day. */
export function ConversationTimeBlock({ at, isInSentence = false, isUnderDay = false, className }: { at: string; isInSentence?: boolean; isUnderDay?: boolean; className?: string }) {
  useContext(TodayContext)
  const words = isUnderDay ? formatTabTimeBlock(at) : formatTabDayTimeBlock(at)
  return <time dateTime={at} title={formatTabFullTimeBlock(at)} className={className}>{isInSentence ? words.replace(/^(Yesterday|Tomorrow)/, day => day.toLowerCase()) : words}</time>
}

/** A row on the conversation's two edges: `mark` at the left, what it holds where the words are. `onClick` makes all of it a button. */
export function ConversationRowBlock({ mark, onClick, className, children }: { mark?: ReactNode; onClick?: () => void; className?: string; children: ReactNode }) {
  const look = cn('flex w-full gap-3 px-5', onClick && 'text-left transition-colors hover:bg-muted/50', className)
  const Part = onClick ? 'span' : 'div'
  const inside = (
    <>
      <Part className="flex w-9 shrink-0 items-start justify-center">{mark}</Part>
      <Part className="block min-w-0 flex-1">{children}</Part>
    </>
  )
  return onClick
    ? <button type="button" onClick={onClick} className={look}>{inside}</button>
    : <div className={look}>{inside}</div>
}

const Words = memo(MarkdownTextBlock)

/**
 * The words of a message, from markdown or drawn by the page (`children`). Code gets a tint, because it lies on
 * a white sheet. `openLink` opens a link to a note in the vault; without it such a link is plain words.
 */
export function ConversationWordsBlock({ text, openLink, children }: { text?: string; openLink?: (path: string) => void; children?: ReactNode }) {
  // A new function each time must not have every message read again as markdown.
  const latest = useRef(openLink)
  latest.current = openLink
  const open = useCallback((path: string) => latest.current?.(path), [])
  return (
    <div className="min-w-0 text-title leading-relaxed text-foreground [overflow-wrap:anywhere] [&_code]:rounded [&_code]:bg-muted [&_code]:px-0.5 [&_code]:py-0.5 [&_code]:text-label [&_pre]:rounded-lg [&_pre]:bg-muted [&_pre]:p-3 [&_li:not(:first-child)]:!mt-2 [&_p[data-starts-bold]:not(:first-child)]:mt-4">
      {children ?? <Words text={text ?? ''} openLink={openLink ? open : null} />}
    </div>
  )
}

/**
 * One message. In a ConversationBlock it is drawn from `items`; by itself it is for the one a conversation
 * opens with. `isFollowUp`: the same person a moment later, so only the words. `isUnderDay`: a heading has the day.
 */
export function ConversationPostBlock({ id, at, who, text, words, under, label, did, place, isFollowUp = false, isUnderDay = false, openLink }: ConversationPostContentBlock & {
  isFollowUp?: boolean
  isUnderDay?: boolean
  openLink?: (path: string) => void
}) {
  const nameLook = 'truncate text-title font-bold text-foreground'
  return (
    <>
      <article data-post={id} className="group flex gap-3 px-5 py-1">
        <div className="flex w-9 shrink-0 items-start justify-center">
          {isFollowUp
            ? <time title={formatTabFullTimeBlock(at)} className="pt-1 text-micro tabular-nums text-muted-foreground opacity-0 group-hover:opacity-100">{formatTabTimeBlock(at).replace(/\s?[AP]M$/i, '')}</time>
            : who.mark ?? <InitialMarkBlock kind={who.isSelf ? 'self' : 'speaker'} name={who.name} place={who.place} lamp={who.lamp} size={36} />}
        </div>
        <div className="min-w-0 flex-1">
          {!isFollowUp && (
            <div className={cn('flex items-baseline gap-x-2 leading-tight', place && 'flex-wrap')}>
              {who.onOpen ? <TextLinkBlock title={who.openTitle} onClick={who.onOpen} className={nameLook}>{who.name}</TextLinkBlock> : <span className={nameLook}>{who.name}</span>}
              <span className="shrink-0 text-label text-muted-foreground">{did && `${did} `}<ConversationTimeBlock at={at} isInSentence={did !== undefined} isUnderDay={isUnderDay} />{place && `, ${place}`}</span>
              {label}
            </div>
          )}
          {words ?? <ConversationWordsBlock text={text} openLink={openLink} />}
        </div>
      </article>
      {under && <ConversationRowBlock className="pb-2">{under}</ConversationRowBlock>}
    </>
  )
}

/** How near the end still counts as reading the newest message. */
const AT_END_PX = 60
/** What is left over the message a conversation opens at, so it does not look cut off. */
const ABOVE_START_PX = 8

/** Everything in it has one right edge: the pane's, and on a very wide window this. */
const AS_WIDE = 'w-full max-w-[1400px]'

const postIn = (scroller: HTMLElement, id: string) => [...scroller.querySelectorAll<HTMLElement>('[data-post]')].find(post => post.dataset.post === id)

/**
 * Give it the page's height. It opens at the newest message and stays at the newest as more arrive, unless the
 * person has scrolled up to read. A short one begins at the top, under what names it.
 */
export function ConversationBlock({ items, days = false, opensAt = 'end', head, foot, earlier, answer, openLink, newestOwn, className }: {
  /** The oldest first. */
  items: readonly ConversationItemBlock[]
  /** A heading over each day, which stays in sight, and only the time on a message: for one that runs for more than a day. */
  days?: boolean
  /** Something to read through instead: from its start, or from one message or thing of the page's own, by its id. Nothing that arrives moves it then. */
  opensAt?: 'end' | 'start' | { post: string }
  /** What it starts with: its title, the first message. */
  head?: ReactNode
  /** What stands after the last message. */
  foot?: ReactNode
  /** There is more before the first one: a button when `onShow` is given, else a line that says so. */
  earlier?: { label: string; busy?: boolean; onShow?: () => void } | null
  /** Where it is answered, mostly a ComposerBlock with `sendOn="enter"`, or a line that says why it cannot be. */
  answer?: ReactNode
  /** Opens a link to a note in the vault. */
  openLink?: (path: string) => void
  /** The newest thing the person did here: when it is another one, it is scrolled to. Their last message in `items` when left out. */
  newestOwn?: string
  className?: string
}) {
  // Left open past midnight, "4:01 PM" becomes "Yesterday, 4:01 PM": drawn again when the day changes, and only then.
  const [today, setToday] = useState(() => toTabDayBlock())
  useVisibleIntervalBlock(() => setToday(toTabDayBlock()), 60_000)
  const flow = conversationFlowBlock(items.map(item => (item.kind === 'post'
    ? { at: item.at, by: item.who.id ?? item.who.name, place: item.place, startsAnew: item.startsAnew }
    : { at: item.at, by: null })), days)
  // Each day's messages with its heading, which stays in sight until the next one pushes it away; one part without a heading where days are not marked.
  const parts: Array<{ day: string | null; from: number; until: number }> = []
  flow.forEach(({ newDay }, index) => {
    if (newDay || index === 0) parts.push({ day: newDay, from: index, until: index + 1 })
    else parts[parts.length - 1].until = index + 1
  })

  const staysAtEnd = opensAt === 'end'
  const scroller = useRef<HTMLDivElement | null>(null)
  const isAtEnd = useRef(staysAtEnd)
  const start = useRef(typeof opensAt === 'object' ? opensAt.post : null)
  const own = newestOwn ?? items.filter(item => item.kind === 'post' && item.who.isSelf).pop()?.id
  const ownBefore = useRef(own)
  /** The first message there was when earlier ones were asked for, and where it stood. */
  const held = useRef<{ id: string; top: number } | null>(null)
  const firstPost = items.find(item => item.kind === 'post')?.id
  useLayoutEffect(() => {
    const element = scroller.current
    if (!element) return
    const topOf = (post: HTMLElement) => post.getBoundingClientRect().top
    const opening = start.current === null ? undefined : postIn(element, start.current)
    start.current = null
    // The day's heading lies over the top of what is scrolled.
    const heading = opening?.closest('section')?.querySelector<HTMLElement>('[data-day]')?.offsetHeight ?? 0
    if (opening) element.scrollTop += topOf(opening) - topOf(element) - ABOVE_START_PX - heading
    if (held.current && firstPost !== held.current.id) {
      const post = postIn(element, held.current.id)
      if (post) element.scrollTop += topOf(post) - held.current.top
      held.current = null
      // One of theirs among the earlier ones is not something they just wrote.
      ownBefore.current = own
    }
    // What they just wrote is always shown.
    if (isAtEnd.current || (own !== undefined && own !== ownBefore.current)) element.scrollTop = element.scrollHeight
    ownBefore.current = own
  }, [items.length, own, firstPost])
  // A pane opening beside it, or a longer draft, changes the room there is: keep the newest in sight.
  useEffect(() => {
    const element = scroller.current
    if (!element) return
    const observer = new ResizeObserver(() => { if (isAtEnd.current) element.scrollTop = element.scrollHeight })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const showEarlier = () => {
    const post = firstPost !== undefined && scroller.current ? postIn(scroller.current, firstPost) : undefined
    if (post && firstPost !== undefined) held.current = { id: firstPost, top: post.getBoundingClientRect().top }
    isAtEnd.current = false
    earlier?.onShow?.()
  }

  return (
    <TodayContext.Provider value={today}>
      <div className={cn('flex h-full min-h-0 flex-col bg-sheet', className)}>
        <div
          ref={scroller}
          onScroll={({ currentTarget: at }) => { isAtEnd.current = staysAtEnd && at.scrollHeight - at.scrollTop - at.clientHeight < AT_END_PX }}
          // A picture that has come makes it longer: the newest stays in sight.
          onLoadCapture={({ currentTarget: at }) => { if (isAtEnd.current) at.scrollTop = at.scrollHeight }}
          className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain"
        >
          <div className={AS_WIDE}>
            {head}
            {earlier && (earlier.onShow
              ? <ConversationRowBlock className="py-2"><Button variant="outline" size="sm" busy={earlier.busy} onClick={showEarlier}>{earlier.label}</Button></ConversationRowBlock>
              : <p className="px-5 pb-2 text-label text-muted-foreground">{earlier.label}</p>)}
          </div>
          {parts.map(({ day, from, until }) => (
            <section key={day ?? ''}>
              {day && <DayLineBlock day={day} />}
              <div className={AS_WIDE}>
                {items.slice(from, until).map((item, index) => {
                  const { hasLine, isFollowUp } = flow[from + index]
                  return (
                    <div key={item.id} data-post={item.kind === 'own' ? item.id : undefined}>
                      {/* Between two messages, from where their words start. */}
                      {hasLine && <div aria-hidden data-line className="py-3 pl-[68px] pr-5"><div className="h-px bg-border/70" /></div>}
                      {item.kind === 'post' ? <ConversationPostBlock {...item} isFollowUp={isFollowUp} isUnderDay={days} openLink={openLink} />
                        : item.kind === 'own' ? item.content
                          : (
                            <ConversationRowBlock className="py-1.5 text-label text-muted-foreground">
                              <p>{item.text}, <ConversationTimeBlock at={item.at} isInSentence isUnderDay={days} /></p>
                              {item.under}
                            </ConversationRowBlock>
                          )}
                    </div>
                  )
                })}
              </div>
            </section>
          ))}
          <div className={AS_WIDE}>{foot}</div>
          <div className="h-3 shrink-0" />
        </div>
        {answer && <div className={cn(AS_WIDE, 'shrink-0 px-5 pb-5 pt-2')}>{answer}</div>}
      </div>
    </TodayContext.Provider>
  )
}

/** "Today", "Yesterday", then "Thursday, December 17", with its year when that is another. */
function dayInFull(day: string): string {
  const words = formatTabDayFromNowBlock(day)
  const date = parseTabDayBlock(day)
  if (!date || words === 'Today' || words === 'Yesterday') return words
  return date.toLocaleDateString(appLocaleBlock(), { weekday: 'long', month: 'long', day: 'numeric', ...(date.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) })
}

/** On a band of its own, so that it never lies over words while it stays at the top. */
function DayLineBlock({ day }: { day: string }) {
  return (
    <div data-day={day} className="sticky top-0 z-10 bg-sheet py-2.5">
      <div aria-hidden className="absolute inset-x-0 top-1/2 h-px bg-border/70" />
      <div className={cn(AS_WIDE, 'relative flex justify-center')}>
        <h3 className="rounded-full border border-border bg-sheet px-3 py-1 text-label font-semibold text-foreground">{dayInFull(day)}</h3>
      </div>
    </div>
  )
}
