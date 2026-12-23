import { toTabDayBlock } from '@/services/lego_blocks/units/tabFormatBlock'

// How the things in a conversation stand to each other, apart from how each is drawn: where a new day
// begins, where a line goes, and which message goes on from the one before it.

/** The same person again within this long is one run of speech, under one name. */
const FOLLOW_UP_MS = 5 * 60 * 1000

export interface ConversationFlowItemBlock {
  at: string
  /** Who said it; null for what is no message. */
  by: string | null
  /** Where it was said, when that was not here. */
  place?: string
  /** Keeps its name and time, whoever spoke before. */
  startsAnew?: boolean
}

export interface ConversationFlowBlock {
  /** The day to write above it, when it is the first of that day. */
  newDay: string | null
  /** A line goes above it: between messages, and around a run of things that are no message, not inside one. */
  hasLine: boolean
  /** The same person a moment later: only the words are drawn. */
  isFollowUp: boolean
}

const dayOf = (at: string) => toTabDayBlock(new Date(at))

/** One answer for each item, in their order. `days`: a heading is written over each day. */
export function conversationFlowBlock(items: readonly ConversationFlowItemBlock[], days: boolean): ConversationFlowBlock[] {
  return items.map((item, index) => {
    const before = items[index - 1] as ConversationFlowItemBlock | undefined
    const newDay = days && (!before || dayOf(before.at) !== dayOf(item.at)) ? dayOf(item.at) : null
    return {
      newDay,
      // A new day is a line already.
      hasLine: before !== undefined && newDay === null && (item.by !== null || before.by !== null),
      isFollowUp: newDay === null && item.by !== null && before?.by === item.by && !item.startsAnew
        && before.place === item.place && Date.parse(item.at) - Date.parse(before.at) < FOLLOW_UP_MS,
    }
  })
}
