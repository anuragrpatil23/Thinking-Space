import { quoteForDay } from '@/services/lego_blocks/units/breakQuotesBlock'

/* The day's line over the Home moon scene: in every phase, not just the late-night
   DJ wind-down. Lifted up into the open canvas above the scene so it never
   overlaps the sprites; only the eyebrow pulses so the quote reads steady.
   Colors flip for the light (day/golden) vs dark (night/late) backdrop. */
export default function MoonDayQuoteBlock({ dj, darkBackdrop }: { dj: boolean; darkBackdrop: boolean }) {
  // One quote per calendar day, fixed for the whole day (see breakQuotesBlock).
  const breakQuote = quoteForDay()
  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        top: -54,
        textAlign: 'center',
        fontFamily: 'ui-monospace, monospace',
      }}
    >
      <div
        style={{
          fontSize: 10,
          letterSpacing: '0.24em',
          textTransform: 'uppercase',
          color: darkBackdrop ? '#7dd3fc' : '#0369a1',
          textShadow: darkBackdrop ? '0 0 8px rgba(125,211,252,0.5)' : 'none',
          animation: 'moon-sign-pulse 2.4s ease-in-out infinite',
        }}
      >
        {dj ? '♪ take a break ♪' : '✿ a little something ✿'}
      </div>
      <div
        style={{
          maxWidth: 440,
          margin: '6px auto 0',
          fontSize: 11,
          lineHeight: 1.5,
          fontStyle: 'italic',
          color: darkBackdrop ? '#e2e8f0' : '#334155',
          textShadow: darkBackdrop ? '0 0 10px rgba(125,211,252,0.25)' : 'none',
        }}
      >
        {`“${breakQuote.text}”`}
      </div>
      {breakQuote.author && (
        <div
          style={{
            marginTop: 3,
            fontSize: 10,
            letterSpacing: '0.1em',
            color: darkBackdrop ? '#94a3b8' : '#64748b',
          }}
        >
          {`— ${breakQuote.author}`}
        </div>
      )}
    </div>
  )
}
