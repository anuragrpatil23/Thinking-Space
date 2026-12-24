import PixelSprite from '@/components/lego_blocks/units/MoonPixelSpriteBlock'
import MoonMessageOverlaysBlock from '@/components/lego_blocks/units/MoonMessageOverlaysBlock'
import SpeechBubbleBlock from '@/components/lego_blocks/units/MoonSpeechBubbleBlock'
import {
  ASTRONAUT,
  ASTRONAUT_ARM_L,
  ASTRONAUT_ARM_R,
  HEADPHONES_ASTRO,
  PX,
  THINK_BUBBLE,
  THINK_DOT,
} from '@/services/lego_blocks/units/moonSpritesBlock'
import { MSG_BODY_ANIMATION, MSG_OUTER_ANIMATION } from '@/services/lego_blocks/units/moonSceneMotionBlock'
import type { MoonSceneAnimationBlock } from '@/services/lego_blocks/units/vaultUiPreferencesBlock'

/* The astronaut of the Home moon scene, at its place there: bobbing, arms, thought bubble, the
   message-animation props and an optional speech bubble. Clawd beside it is MoonClawdBlock.
   Needs MoonSceneKeyframesBlock on the page. */
export default function MoonAstronautBlock({ anim, dj, message }: {
  anim: MoonSceneAnimationBlock
  dj: boolean
  message: string | null
}) {
  const bodyMsgAnimation = MSG_BODY_ANIMATION[anim]
  const outerMsgAnimation = MSG_OUTER_ANIMATION[anim]
  return (
    <div
      style={{
        position: 'absolute',
        left: 140,
        bottom: 52,
        animation: outerMsgAnimation
          ?? (dj || bodyMsgAnimation ? undefined : 'moon-rare-hop 18s ease-in-out infinite'),
      }}
    >
      <div
        style={{
          position: 'relative',
          // hang/backflip rotate about the center so the sprite stays in place
          transformOrigin: anim === 'hang' || anim === 'backflip' ? 'center' : 'bottom center',
          animation: bodyMsgAnimation
            ?? (dj
              ? 'moon-dj-bob 0.52s ease-in-out infinite alternate'
              : 'moon-bob 3.2s ease-in-out infinite'),
        }}
      >
        <PixelSprite rows={ASTRONAUT} />
        {/* arms: think-waggle by day, pump + scratch at night, message overrides */}
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            animation: anim === 'wave'
              ? undefined
              : anim === 'cheer'
                ? 'moon-msg-cheer-l 0.5s ease-in-out infinite alternate'
                : dj
                  ? 'moon-arm-pump-l 0.52s ease-in-out infinite alternate'
                  : 'moon-arm-think-l 18s ease-in-out infinite',
            transformOrigin: `${3 * PX}px ${6.5 * PX}px`,
          }}
        >
          <PixelSprite rows={ASTRONAUT_ARM_L} />
        </div>
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            animation: anim === 'wave'
              ? 'moon-msg-wave 0.6s ease-in-out infinite alternate'
              : anim === 'cheer'
                ? 'moon-msg-cheer-r 0.5s ease-in-out infinite alternate'
                : dj
                  ? 'moon-arm-scratch 0.26s ease-in-out infinite alternate'
                  : 'moon-arm-think-r 18s ease-in-out infinite',
            transformOrigin: `${9 * PX}px ${6.5 * PX}px`,
          }}
        >
          <PixelSprite rows={ASTRONAUT_ARM_R} />
        </div>
        {/* headphones at night — band sits one row above the helmet */}
        {dj && (
          <div style={{ position: 'absolute', left: 0, top: -PX }}>
            <PixelSprite rows={HEADPHONES_ASTRO} />
          </div>
        )}
        <MoonMessageOverlaysBlock
          anim={anim}
          skateboardLeft={6}
          skateboardTop={ASTRONAUT.length * PX - 2}
          hatLeft={2}
          hatTop={-20}
          wandLeft={52}
          wandTop={26}
          tailLeft={-8}
          tailTop={44}
          tailColor="G"
        />
        {/* thought bubble floats up-right of the helmet (day only, idle) */}
        {!dj && message === null && anim === 'none' && (
          <div
            style={{
              position: 'absolute',
              left: 44,
              top: -34,
            }}
          >
            {/* The bubble and its dots fade each by itself: a group fading as one is drawn into
                a picture of its own first, and the whole of Home with it (weak-computers.md). */}
            <div style={{ position: 'relative' }}>
              <div style={{ animation: 'moon-think-bubble 18s ease-in-out infinite', opacity: 0 }}>
                <PixelSprite rows={THINK_BUBBLE} px={4} />
              </div>
              {[0, 1, 2].map(i => (
                <div
                  key={i}
                  style={{
                    position: 'absolute',
                    left: 12 + i * 8,
                    top: 8,
                    animation: `moon-think-dot-${i + 1} 18s ease-in-out infinite`,
                    opacity: 0,
                  }}
                >
                  <PixelSprite rows={THINK_DOT} px={4} />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
      {/* scheduled message speech bubble — outside the animated body so the
          text never mirrors or tilts with dance/spin */}
      {message !== null && (
        <div
          style={{
            position: 'absolute',
            left: 40,
            bottom: ASTRONAUT.length * PX + 12,
            animation: 'moon-msg-bubble-float 3.2s ease-in-out infinite',
          }}
        >
          <SpeechBubbleBlock text={message} />
        </div>
      )}
    </div>
  )
}
