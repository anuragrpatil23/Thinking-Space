import { cn } from '@/lib/utils'
import { CONNECTION_MARK_PALETTE_BLOCK as P } from '@/components/lego_blocks/units/connectionMarkPaletteBlock'

// Each service's own small mark, drawn on its tile: Settings ▸ Accounts' rows and sheets.

type DrawnMarkBlock = 'server' | 'claude' | 'claudeCode' | 'openai' | 'azure' | 'github' | 'google'
/** A service the app knows, or one letter for any other (a personal tab's own sign-in). */
export type ConnectionMarkIdBlock = DrawnMarkBlock | { letter: string }

const RAYS = Array.from({ length: 12 }, (_, i) => {
  const a = (i * 30 * Math.PI) / 180
  const outer = i % 2 ? 8.4 : 9.6
  return { x1: 12 + 2.6 * Math.cos(a), y1: 12 + 2.6 * Math.sin(a), x2: 12 + outer * Math.cos(a), y2: 12 + outer * Math.sin(a) }
})

function Glyph({ id }: { id: DrawnMarkBlock }) {
  switch (id) {
    case 'server':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke={P.server.ink} strokeWidth={1.8} strokeLinecap="round">
          <rect x="4" y="4" width="16" height="6.5" rx="1.6" /><rect x="4" y="13.5" width="16" height="6.5" rx="1.6" />
          <path d="M7.5 7.25h.01M7.5 16.75h.01" />
        </svg>
      )
    case 'claude':
      return <svg viewBox="0 0 24 24" stroke={P.claude.ink} strokeWidth={2.1} strokeLinecap="round">{RAYS.map((r, i) => <line key={i} {...r} />)}</svg>
    case 'claudeCode':
      return <svg viewBox="0 0 24 24" fill="none" stroke={P.claudeCode.ink} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M6 8l4 4-4 4" /><path d="M12.5 16.5h5.5" /></svg>
    case 'openai':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6}>
          <g transform="translate(12 12)">{[0, 60, 120, 180, 240, 300].map(r => <ellipse key={r} rx="3.2" ry="7.4" transform={`rotate(${r}) translate(0 -1.2)`} />)}</g>
        </svg>
      )
    case 'azure':
      return <svg viewBox="0 0 24 24" fill={P.azure.ink}><path d="M10.2 3.5h5.1L9.5 20.5H4.3z" opacity=".85" /><path d="M13.6 9.2l6.1 11.3H9.9l5-1.9-3.1-3.9z" /></svg>
    case 'github':
      return (
        <svg viewBox="0 0 16 16" fill="currentColor">
          <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38v-1.34c-2.23.48-2.7-1.07-2.7-1.07-.36-.92-.89-1.17-.89-1.17-.73-.5.06-.49.06-.49.8.06 1.23.83 1.23.83.72 1.22 1.87.87 2.33.66.07-.52.28-.87.5-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.6 7.6 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48v2.2c0 .21.15.46.55.38A8 8 0 0 0 16 8c0-4.42-3.58-8-8-8z" />
        </svg>
      )
    case 'google':
      return (
        <svg viewBox="0 0 48 48">
          <path fill={P.google.red} d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.9 6.1C12.5 13.6 17.8 9.5 24 9.5z" />
          <path fill={P.google.blue} d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 7l7.2 5.6c4.2-3.9 7.1-9.6 7.1-17.1z" />
          <path fill={P.google.yellow} d="M10.5 28.6A14.4 14.4 0 0 1 9.5 24c0-1.6.3-3.2.8-4.6l-7.9-6.1A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.7l7.9-6.1z" />
          <path fill={P.google.green} d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.2-5.6c-2 1.4-4.7 2.3-8.7 2.3-6.2 0-11.5-4.2-13.4-9.9l-7.9 6.1C6.6 42.6 14.6 48 24 48z" />
        </svg>
      )
  }
}

/** A service's mark on its tile. `size` is the tile's side in px (30 on a row, 40 in a sheet). */
/** One-colour marks take the app's own foreground, so they read in light and dark. */
const MONO: ReadonlySet<DrawnMarkBlock> = new Set(['github', 'openai'])

export function ConnectionMarkBlock({ id, size = 30, className }: { id: ConnectionMarkIdBlock; size?: number; className?: string }) {
  if (typeof id === 'object') {
    return (
      <span aria-hidden className={cn('flex shrink-0 items-center justify-center bg-muted font-semibold text-foreground', className)} style={{ width: size, height: size, borderRadius: Math.round(size * 0.26) }}>
        {id.letter.slice(0, 1).toUpperCase()}
      </span>
    )
  }
  const mono = MONO.has(id)
  const tile = mono ? undefined : (P as Record<string, { tile: string }>)[id]?.tile
  return (
    <span
      aria-hidden
      className={cn('flex shrink-0 items-center justify-center overflow-hidden', mono && 'bg-foreground text-background', id === 'google' && 'ring-1 ring-inset ring-border', className)}
      style={{ width: size, height: size, borderRadius: Math.round(size * 0.26), background: tile }}
    >
      <span style={{ width: Math.round(size * 0.62), height: Math.round(size * 0.62) }} className="flex [&>svg]:h-full [&>svg]:w-full">
        <Glyph id={id} />
      </span>
    </span>
  )
}
