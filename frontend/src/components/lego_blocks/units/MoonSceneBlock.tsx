/**
 * MoonSceneBlock — decorative pixel-art moon scene (astronaut + Clawd, the
 * Claude Code mascot) rendered in canvas world-space so it pans/zooms with
 * the board. Sprites are code-drawn via box-shadow pixels: no image assets.
 *
 * Day/golden: idle life — the astronaut periodically "thinks" (dot-by-dot
 * thought bubble) and rarely does a big moon hop; Clawd blinks, thinks in
 * terminal (`>_` bubble), and occasionally wiggles.
 *
 * Late night (23:00–05:00 via useTimeOfDayBlock, NOT dark mode — people run
 * dark mode all day): the two of them DJ — deck with scratching records,
 * beat-bobbing, floating notes, and a pulsing "take a break" sign. Evening
 * ('night' phase) keeps the idle scene on the night backdrop. All motion is
 * pure CSS keyframes, played a few pictures a second (useSteppedMotionBlock).
 */

import { useRef } from 'react'
import { useSteppedMotionBlock } from '@/components/lego_blocks/hooks/shared/useSteppedMotionBlock'
import { useTimeOfDayBlock, isDarkPhaseBlock } from '@/components/lego_blocks/hooks/shared/useTimeOfDayBlock'
import { useMoonSceneMessagesBlock } from '@/components/lego_blocks/hooks/shared/useMoonSceneMessagesBlock'
import { useMoonSceneIdleAnimationsBlock } from '@/components/lego_blocks/hooks/shared/useMoonSceneIdleAnimationsBlock'
import type { MoonSceneAnimationBlock } from '@/services/lego_blocks/units/vaultUiPreferencesBlock'
import { FLAG } from '@/services/lego_blocks/units/moonSpritesBlock'
import PixelSprite from '@/components/lego_blocks/units/MoonPixelSpriteBlock'
import MoonAstronautBlock from '@/components/lego_blocks/units/MoonAstronautBlock'
import MoonClawdBlock from '@/components/lego_blocks/units/MoonClawdBlock'
import MoonDayQuoteBlock from '@/components/lego_blocks/units/MoonDayQuoteBlock'
import MoonDjDeckBlock from '@/components/lego_blocks/units/MoonDjDeckBlock'
import MoonSurfaceBlock, { MOON_SURFACE_HEIGHT_BLOCK, MOON_SURFACE_WIDTH_BLOCK } from '@/components/lego_blocks/units/MoonSurfaceBlock'
import MoonSceneKeyframesBlock from '@/components/lego_blocks/units/MoonSceneKeyframesBlock'

export default function MoonSceneBlock({ x, y, showQuote = true }: { x: number; y: number; showQuote?: boolean }) {
  const sceneRef = useRef<HTMLDivElement>(null)
  useSteppedMotionBlock(sceneRef)
  const phase = useTimeOfDayBlock()
  const dj = phase === 'late'
  const activeMessages = useMoonSceneMessagesBlock()
  const { animations: idleAnimations, playBurst } = useMoonSceneIdleAnimationsBlock()
  const astroMsg = activeMessages.astronaut
  const clawdMsg = activeMessages.clawd
  // Scheduled messages take priority; otherwise the idle rotation (or a
  // click-triggered burst) may play a random animation. Night DJ mode keeps
  // its own show.
  const astroAnim: MoonSceneAnimationBlock = astroMsg
    ? astroMsg.animation
    : dj ? 'none' : idleAnimations.astronaut
  const clawdAnim: MoonSceneAnimationBlock = clawdMsg
    ? clawdMsg.animation
    : dj ? 'none' : idleAnimations.clawd

  return (
    <div
      ref={sceneRef}
      aria-hidden
      style={{
        position: 'absolute',
        left: x,
        top: y,
        width: MOON_SURFACE_WIDTH_BLOCK,
        height: MOON_SURFACE_HEIGHT_BLOCK + 130,
        pointerEvents: 'none',
        zIndex: 1,
        // Own compositing layer. Without this the scene's ~18 infinite
        // animations repaint into the shared canvas world layer, which is
        // 4500x4500 (docs/contracts/ENERGY.md) — so a 520x240 pixel-art scene
        // dirties a 20-megapixel surface 60 times a second, and every sprite
        // is a 1px div carrying up to 100 box-shadow entries to re-rasterize.
        // Measured 2026-08-11: moon on screen 35.7% GPU, off screen 1.8%.
        // A layer of its own confines the invalidation to this box.
        //
        // This is a rendering hint only — no keyframe, timing, geometry, or
        // paint order changes, so the scene is pixel-identical.
        willChange: 'transform',
      }}
    >
      <MoonSceneKeyframesBlock />

      <MoonSurfaceBlock />

      {dj ? (
        <MoonDjDeckBlock />
      ) : (
        /* flag by day */
        <div
          style={{
            position: 'absolute',
            left: 250,
            bottom: 62,
            animation: 'moon-flag-wave 4s ease-in-out infinite',
            transformOrigin: 'bottom left',
          }}
        >
          <PixelSprite rows={FLAG} px={4} />
        </div>
      )}

      {/* The flat (iOS/web) frame passes showQuote=false: its scene wrapper
          clips at the sprite bounds, so this canvas-space float would land
          under the status bar — HomeWelcomeBlock renders the quote in-flow
          there instead. */}
      {showQuote && <MoonDayQuoteBlock dj={dj} darkBackdrop={isDarkPhaseBlock(phase)} />}

      <MoonAstronautBlock anim={astroAnim} dj={dj} message={astroMsg?.text ?? null} />

      {/* clawd */}
      <MoonClawdBlock
        anim={clawdAnim}
        dj={dj}
        message={clawdMsg?.text ?? null}
        style={{ position: 'absolute', left: 312, bottom: 48 }}
      />

      {/* click targets over each sprite — kept tight so they don't swallow
          canvas pan gestures elsewhere; clicking plays a random burst */}
      {[
        { left: 136, bottom: 50, width: 68, height: 78 },
        { left: 308, bottom: 46, width: 88, height: 62 },
      ].map(hit => (
        <div
          key={hit.left}
          onClick={playBurst}
          style={{
            position: 'absolute',
            left: hit.left,
            bottom: hit.bottom,
            width: hit.width,
            height: hit.height,
            pointerEvents: 'auto',
            cursor: 'default',
          }}
        />
      ))}
    </div>
  )
}
