// The categories' colours (docs/contracts/UI-STYLES.md) spelled out as whole class names, which is
// the only form Tailwind can see. For a thing's own colour: a theme, a tag, a person.

export type ToneBlock = 'blue' | 'teal' | 'violet' | 'orange' | 'rose' | 'indigo' | 'lime' | 'fuchsia' | 'cyan' | 'brown' | 'slate'

interface ToneClassesBlock { text: string; dot: string; wash: string; line: string }

export const TONE_CLASS_BLOCK: Record<ToneBlock, ToneClassesBlock> = {
  blue: { text: 'text-tone-blue', dot: 'bg-tone-blue-vivid', wash: 'bg-tone-blue-vivid/20', line: 'border-tone-blue-vivid' },
  teal: { text: 'text-tone-teal', dot: 'bg-tone-teal-vivid', wash: 'bg-tone-teal-vivid/20', line: 'border-tone-teal-vivid' },
  violet: { text: 'text-tone-violet', dot: 'bg-tone-violet-vivid', wash: 'bg-tone-violet-vivid/20', line: 'border-tone-violet-vivid' },
  orange: { text: 'text-tone-orange', dot: 'bg-tone-orange-vivid', wash: 'bg-tone-orange-vivid/20', line: 'border-tone-orange-vivid' },
  rose: { text: 'text-tone-rose', dot: 'bg-tone-rose-vivid', wash: 'bg-tone-rose-vivid/20', line: 'border-tone-rose-vivid' },
  indigo: { text: 'text-tone-indigo', dot: 'bg-tone-indigo-vivid', wash: 'bg-tone-indigo-vivid/20', line: 'border-tone-indigo-vivid' },
  lime: { text: 'text-tone-lime', dot: 'bg-tone-lime-vivid', wash: 'bg-tone-lime-vivid/20', line: 'border-tone-lime-vivid' },
  fuchsia: { text: 'text-tone-fuchsia', dot: 'bg-tone-fuchsia-vivid', wash: 'bg-tone-fuchsia-vivid/20', line: 'border-tone-fuchsia-vivid' },
  cyan: { text: 'text-tone-cyan', dot: 'bg-tone-cyan-vivid', wash: 'bg-tone-cyan-vivid/20', line: 'border-tone-cyan-vivid' },
  brown: { text: 'text-tone-brown', dot: 'bg-tone-brown-vivid', wash: 'bg-tone-brown-vivid/20', line: 'border-tone-brown-vivid' },
  slate: { text: 'text-tone-slate', dot: 'bg-tone-slate-vivid', wash: 'bg-tone-slate-vivid/20', line: 'border-tone-slate-vivid' },
}
