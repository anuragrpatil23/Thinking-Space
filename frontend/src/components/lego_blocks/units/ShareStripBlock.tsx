// A share, drawn as one strip cut into pieces: the pile and its parts. The
// counted shares are outlines; the guessed shares are filled, coloured by the
// piece's kind, in the same order, so a guess that has learnt the counts fills
// its outlines exactly. Only pieces wide enough to read are labelled. The
// right next piece is marked underneath.
import type { ShareStripPieceBlock } from '@/services/lego_blocks/units/trainingPictureMathBlock'
import { kindColourBlock, pieceLabelBlock } from '@/services/lego_blocks/units/trainingPictureStyleBlock'

export interface ShareStripBlockProps {
  pieces: ShareStripPieceBlock[]
  menu: { piece: string; kind: string }[]
  width: number
  height?: number
  /** 'counted' draws the outlines with a faint fill; 'guessed' fills the guess and keeps the outlines over it. */
  mode: 'counted' | 'guessed'
  /** Shown when there is no count at all (a condition never seen in training). */
  emptyLabel?: string
  className?: string
}

export default function ShareStripBlock({ pieces, menu, width, height = 34, mode, emptyLabel, className }: ShareStripBlockProps) {
  const top = 2
  const bar = height - 14
  const hasCount = pieces.some(p => p.counted && p.counted[1] - p.counted[0] > 0)
  const x = (v: number) => 1 + v * (width - 2)
  const kindOf = (id: number) => (id >= 0 ? menu[id]?.kind ?? 'symbol' : 'other')
  const labelOf = (id: number) => (id >= 0 ? pieceLabelBlock(menu[id]?.piece ?? '?') : 'other')
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className={className} role="img" aria-label={mode === 'counted' ? 'Counted shares' : 'Guessed shares'}>
      <defs>
        <pattern id="share-strip-other" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="5" height="5" fill="currentColor" opacity="0.06" />
          <line x1="0" y1="0" x2="0" y2="5" stroke="currentColor" strokeOpacity="0.25" strokeWidth="1.5" />
        </pattern>
      </defs>
      <rect x={x(0)} y={top} width={x(1) - x(0)} height={bar} fill="none" stroke="currentColor" strokeOpacity={0.25} />
      {mode === 'guessed' && pieces.map(p => p.guessed && p.guessed[1] > p.guessed[0] && (
        <rect key={`g${p.id}`} x={x(p.guessed[0])} y={top} width={Math.max(0.5, x(p.guessed[1]) - x(p.guessed[0]))} height={bar}
          fill={p.id < 0 ? 'url(#share-strip-other)' : kindColourBlock(kindOf(p.id))} fillOpacity={p.id < 0 ? 1 : 0.85} />
      ))}
      {mode === 'counted' && pieces.map(p => p.counted && p.counted[1] > p.counted[0] && (
        <rect key={`f${p.id}`} x={x(p.counted[0])} y={top} width={Math.max(0.5, x(p.counted[1]) - x(p.counted[0]))} height={bar}
          fill={p.id < 0 ? 'url(#share-strip-other)' : kindColourBlock(kindOf(p.id))} fillOpacity={p.id < 0 ? 1 : 0.22} />
      ))}
      {pieces.map(p => p.counted && p.counted[1] > p.counted[0] && (
        <rect key={`c${p.id}`} x={x(p.counted[0])} y={top} width={Math.max(0.5, x(p.counted[1]) - x(p.counted[0]))} height={bar}
          fill="none" stroke="currentColor" strokeWidth={1.25} strokeOpacity={0.85} />
      ))}
      {pieces.map(p => {
        const span = mode === 'counted' ? p.counted : p.guessed ?? p.counted
        if (!span || p.id < 0) return null
        const w = x(span[1]) - x(span[0])
        const label = labelOf(p.id)
        if (w < Math.max(14, label.length * 6.2 + 4)) return null
        return <text key={`t${p.id}`} x={(x(span[0]) + x(span[1])) / 2} y={top + bar / 2 + 4} textAnchor="middle" fontSize={11} className="fill-foreground font-mono" style={{ pointerEvents: 'none' }}>{label}</text>
      })}
      {pieces.filter(p => p.right).map(p => {
        const span = p.counted ?? p.guessed
        if (!span) return null
        const cx = x((span[0] + span[1]) / 2)
        return <path key="right" d={`M${cx - 4},${height - 1} L${cx + 4},${height - 1} L${cx},${height - 8} Z`} className="fill-foreground" />
      })}
      {!hasCount && emptyLabel && mode === 'counted' && (
        <text x={width / 2} y={top + bar / 2 + 4} textAnchor="middle" fontSize={11} className="fill-muted-foreground font-sans">{emptyLabel}</text>
      )}
    </svg>
  )
}
