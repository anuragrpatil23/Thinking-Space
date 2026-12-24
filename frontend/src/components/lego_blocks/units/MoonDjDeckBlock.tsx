import PixelSprite from '@/components/lego_blocks/units/MoonPixelSpriteBlock'
import {
  DISCO_BALL,
  DISCO_SHINE,
  DJ_DECK,
  DJ_DISC_DOTS,
  noteRows,
  PALETTE,
  sparkleRows,
} from '@/services/lego_blocks/units/moonSpritesBlock'

/* The late night's stage in the Home moon scene, where the flag stands by day: the deck with its
   scratching records, the disco ball and its glints, the notes. Needs MoonSceneKeyframesBlock on the page. */
export default function MoonDjDeckBlock() {
  return (
    <>
      {/* DJ deck where the flag stands by day */}
      <div style={{ position: 'absolute', left: 206, bottom: 56 }}>
        <div style={{ position: 'relative' }}>
          <PixelSprite rows={DJ_DECK} />
          <div
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              animation: 'moon-disc-scratch 0.6s steps(1) infinite',
            }}
          >
            <PixelSprite rows={DJ_DISC_DOTS} />
          </div>
        </div>
      </div>

      {/* disco ball hanging above the deck, swaying from its string */}
      <div
        style={{
          position: 'absolute',
          left: 236,
          top: 18,
          animation: 'moon-disco-sway 3.4s ease-in-out infinite alternate',
          transformOrigin: 'top center',
        }}
      >
        {/* string */}
        <div style={{ width: 2, height: 14, margin: '0 auto', background: PALETTE.G }} />
        {/* ball with shine sweep clipped to its bounds */}
        <div style={{ position: 'relative', width: 36, height: 32, overflow: 'hidden' }}>
          <PixelSprite rows={DISCO_BALL} px={4} />
          <div
            style={{
              position: 'absolute',
              left: 0,
              top: 8,
              animation: 'moon-disco-spin 1.8s steps(10) infinite',
            }}
          >
            <PixelSprite rows={DISCO_SHINE} px={4} />
          </div>
        </div>
      </div>

      {/* colored glints thrown off the ball */}
      {[
        { left: 200, top: 34, delay: 0, color: 'V' },
        { left: 290, top: 26, delay: 0.5, color: 'R' },
        { left: 214, top: 70, delay: 1.0, color: 'Y' },
        { left: 282, top: 78, delay: 1.5, color: 'W' },
      ].map(g => (
        <div
          key={`${g.left}-${g.top}`}
          style={{
            position: 'absolute',
            left: g.left,
            top: g.top,
            animation: `moon-msg-sparkle 2s ease-in-out ${g.delay}s infinite`,
            opacity: 0,
          }}
        >
          <PixelSprite rows={sparkleRows(g.color)} px={3} />
        </div>
      ))}

      {/* floating notes above the deck */}
      {[
        { left: 210, delay: 0, color: 'V' },
        { left: 248, delay: 0.7, color: 'R' },
        { left: 284, delay: 1.4, color: 'W' },
      ].map(n => (
        <div
          key={n.left}
          style={{
            position: 'absolute',
            left: n.left,
            bottom: 110,
            animation: `moon-note-rise 2.2s ease-out ${n.delay}s infinite`,
            opacity: 0,
          }}
        >
          <PixelSprite rows={noteRows(n.color)} px={3} />
        </div>
      ))}
    </>
  )
}
