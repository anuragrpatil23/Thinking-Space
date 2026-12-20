// A drawing's details: the words that go with it, given as data and laid out
// by whoever shows them (the app's side panel, or the kit's own panel in the
// page). The page is untrusted (SECURITY.md, "A drawing's details"): what it
// gives is checked field by field and kept as Markdown text, rendered with no
// raw HTML, no images and no outside links. The only links that do anything
// are to the drawing's own steps (#step=3) and things (#thing=heart).
//
// window.drawing = {
//   moments: [{ name, text?, detail? }],            // detail: Markdown for that step
//   details: {
//     things: [{ id, title, text }],                // shown when the thing is tapped
//     sections: [{ title, text }],                  // page-wide: an overview, the words
//   },
//   shown: 'heart',                                 // the thing tapped last ('' for none)
//   show(id), hostDetails(yes)                      // asked by the app; both optional
// }

export interface DrawingThingBlock { id: string; title: string; text: string }
export interface DrawingSectionBlock { title: string; text: string }
export interface DrawingDetailsBlock {
  /** Markdown for each step, by its place; '' where a step has none. */
  steps: string[]
  things: DrawingThingBlock[]
  sections: DrawingSectionBlock[]
}

export const DRAWING_DETAILS_LIMITS_BLOCK = {
  things: 300,
  sections: 40,
  title: 120,
  text: 8000,
  /** All the text together. */
  total: 200_000,
} as const

const ID = /^[A-Za-z0-9][\w.-]{0,63}$/
export const isDrawingThingIdBlock = (s: unknown): s is string => typeof s === 'string' && ID.test(s)

// control characters out, except new lines and tabs, which Markdown needs
// eslint-disable-next-line no-control-regex
const clean = (s: string) => s.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '')

/**
 * Read the details a page gives. Anything not as expected, or over a limit,
 * drops the details whole (the step report is unaffected). Null when the page gives none.
 */
export function parseDrawingDetailsBlock(raw: { details?: unknown; steps?: unknown }): DrawingDetailsBlock | null {
  const L = DRAWING_DETAILS_LIMITS_BLOCK
  const steps = raw.steps === undefined ? [] : raw.steps
  const d = raw.details === undefined ? {} : raw.details
  if (!Array.isArray(steps) || !steps.every((s) => typeof s === 'string' && s.length <= L.text)) return null
  if (!d || typeof d !== 'object' || Array.isArray(d)) return null
  const { things = [], sections = [] } = d as { things?: unknown; sections?: unknown }
  if (!Array.isArray(things) || things.length > L.things || !Array.isArray(sections) || sections.length > L.sections) return null
  const text = (v: unknown, max: number) => typeof v === 'string' && v.length <= max
  const okThings = things.every((t) => t && typeof t === 'object' && isDrawingThingIdBlock((t as DrawingThingBlock).id) && text((t as DrawingThingBlock).title, L.title) && text((t as DrawingThingBlock).text, L.text))
  const okSections = sections.every((s) => s && typeof s === 'object' && text((s as DrawingSectionBlock).title, L.title) && text((s as DrawingSectionBlock).text, L.text))
  if (!okThings || !okSections) return null
  const out: DrawingDetailsBlock = {
    steps: (steps as string[]).map(clean),
    things: (things as DrawingThingBlock[]).map((t) => ({ id: t.id, title: clean(t.title).trim(), text: clean(t.text) })),
    sections: (sections as DrawingSectionBlock[]).map((s) => ({ title: clean(s.title).trim(), text: clean(s.text) })),
  }
  if (new Set(out.things.map((t) => t.id)).size !== out.things.length) return null
  const total = out.steps.join('').length + out.things.reduce((n, t) => n + t.title.length + t.text.length, 0) + out.sections.reduce((n, s) => n + s.title.length + s.text.length, 0)
  if (total > L.total) return null
  if (!out.steps.some(Boolean) && !out.things.length && !out.sections.length) return null
  return out
}

export type DrawingDetailLinkBlock = { kind: 'step'; step: number } | { kind: 'thing'; id: string }

/**
 * What a link in the details does: move to one of the drawing's steps, or show
 * one of its things. Anything else (a web address, javascript:, a step it does
 * not have, a thing it did not name) does nothing and is shown as plain words.
 */
export function drawingDetailLinkBlock(href: string | undefined, d: { steps: number; things: readonly { id: string }[] }): DrawingDetailLinkBlock | null {
  if (!href) return null
  const step = /^#step=([1-9]\d{0,3})$/.exec(href)
  if (step) { const n = Number(step[1]); return n <= d.steps ? { kind: 'step', step: n } : null }
  const thing = /^#thing=([^&#\s]+)$/.exec(href)
  if (thing && isDrawingThingIdBlock(thing[1]) && d.things.some((t) => t.id === thing[1])) return { kind: 'thing', id: thing[1] }
  return null
}
