// The side rail's names under its icons, when Settings → Navigation shows them.
/** A rail item's padding: the icon alone, or the icon with its name under it (Settings → Navigation). */
export const railItemShapeBlock = (labelsShown: boolean): string => (labelsShown ? 'flex-col gap-0.5 px-0.5 py-1.5' : 'px-2 py-2')

/** The name under a rail icon: one or two short lines, never wider than the rail. */
export function RailLabelBlock({ text }: { text: string }) {
  return <span className="line-clamp-2 w-full break-words text-center text-nano leading-tight">{text}</span>
}
