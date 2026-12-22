// The name and icon text a person gave their tabs in Settings, over the ones in each `tab.tsx`.
// Held here once read (personalTabNamesOrch), so every place that draws a tab says the same.

export interface PersonalTabNameBlock {
  /** Empty: the tab's own. */
  label: string
  /** Up to three letters or an emoji. Empty: the tab's own icon. */
  iconText: string
}

// Every engine the app runs on has it; the project's TypeScript library list is older
const { Segmenter } = Intl as unknown as { Segmenter: new () => { segment: (text: string) => Iterable<{ segment: string }> } }
const OWN: PersonalTabNameBlock = { label: '', iconText: '' }
const LONGEST_LABEL = 40
let names: Readonly<Record<string, PersonalTabNameBlock>> = {}
const listeners = new Set<() => void>()

/** What was typed, or found in a file, as something the rail can show. */
export function cleanPersonalTabNameBlock(value: unknown): PersonalTabNameBlock {
  const { label, iconText } = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>
  const text = (raw: unknown) => (typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim() : '')
  // Counted as a person counts them: a flag or a family is one
  const signs = Array.from(new Segmenter().segment(text(iconText).replace(/ /g, '')), part => part.segment)
  return { label: text(label).slice(0, LONGEST_LABEL).trim(), iconText: signs.slice(0, 3).join('') }
}

export function personalTabNamesBlock(): Readonly<Record<string, PersonalTabNameBlock>> {
  return names
}

export function personalTabNameBlock(id: string): PersonalTabNameBlock {
  return names[id] ?? OWN
}

export function registerPersonalTabNamesBlock(next: Record<string, PersonalTabNameBlock>): void {
  names = { ...names, ...next }
  listeners.forEach(listener => listener())
}

export function subscribePersonalTabNamesBlock(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/** A tab as it is shown: its own statements with the person's name and icon text over them. */
export function namedPersonalTabBlock<T extends { id: string; label: string; iconText?: string }>(tab: T, given: PersonalTabNameBlock = personalTabNameBlock(tab.id)): T {
  if (!given.label && !given.iconText) return tab
  return { ...tab, label: given.label || tab.label, ...(given.iconText ? { iconText: given.iconText } : {}) }
}
