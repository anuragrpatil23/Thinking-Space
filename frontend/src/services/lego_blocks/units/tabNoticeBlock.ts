import { errorWordsBlock } from '@/services/lego_blocks/units/errorWordsBlock'
// The small messages a personal tab shows at the bottom of its page: "Saved",
// "Removed Dune · Undo", "Could not save: …". This file is only the list; the
// page frame (TabPageBlock) draws it, so any code, a hook included, can say
// something without holding a component.

export type TabNoticeToneBlock = 'plain' | 'good' | 'bad'

export interface TabNoticeBlock {
  id: number
  text: string
  tone: TabNoticeToneBlock
  /** One thing the person can do about it, such as Undo. */
  action?: { label: string; run: () => unknown }
  /** How long it stays; a notice with an action stays longer by default. */
  durationMs: number
  /** Called when it is on the screen: until then nobody has been told. */
  onShown?: () => void
}

let nextId = 1
let notices: TabNoticeBlock[] = []
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of [...listeners]) listener()
}

export function showTabNoticeBlock(input: {
  text: string
  tone?: TabNoticeToneBlock
  /** `{ label: 'Undo', onClick }`, as every other action in the kit. `run` is its older name. */
  action?: { label: string } & ({ onClick: () => unknown } | { run: () => unknown })
  durationMs?: number
  onShown?: () => void
}): number {
  const id = nextId
  nextId += 1
  const tone = input.tone ?? 'plain'
  const durationMs = input.durationMs ?? (input.action ? 8000 : tone === 'bad' ? 7000 : 3500)
  // At most three on screen: an older one gives way to a newer one.
  const action = input.action && { label: input.action.label, run: 'onClick' in input.action ? input.action.onClick : input.action.run }
  notices = [...notices.slice(-2), { id, text: input.text, tone, action, durationMs, onShown: input.onShown }]
  emit()
  return id
}

/** Say that something failed, in the error's own words. */
export function showTabErrorNoticeBlock(what: string, error: unknown): number {
  const reason = errorWordsBlock(error instanceof Error ? error.message : String(error))
  return showTabNoticeBlock({ text: `${what}: ${reason}`, tone: 'bad' })
}

export function dismissTabNoticeBlock(id: number): void {
  if (!notices.some(notice => notice.id === id)) return
  notices = notices.filter(notice => notice.id !== id)
  emit()
}

export function getTabNoticesBlock(): TabNoticeBlock[] {
  return notices
}

export function subscribeTabNoticesBlock(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
