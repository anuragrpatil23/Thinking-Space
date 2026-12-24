import { useEffect, useRef, useState } from 'react'
import { pictureRateBlock } from '@/services/lego_blocks/units/pictureRateBlock'
import { onUntouchedBlock } from '@/services/lego_blocks/units/untouchedBlock'
import { useRouteActivityBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'

type Star = {
  x: number
  y: number
  r: number
  alpha: number
}

type ShootingStar = {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  maxLife: number
}

interface StarfieldProps {
  starColor?: string
  shootingColor?: string
}

// Tuning: stars are static — no twinkle animation, nothing drawn again while
// idle. The RAF loop only spins while a shooting star is in flight (~1.5s),
// on a canvas of its own that is there for no longer.
// Shooting stars are deliberately rare; they're a flourish, not the focus. They rest with the
// moon: none once nobody has touched the app for a minute.
const SHOOT_MIN_GAP_MS = 30_000
const SHOOT_MAX_GAP_MS = 60_000

/** `#rgb` / `#rrggbb` → [r, g, b], so the shooting-star gradient can build
 *  rgba() stops from the same color the static stars use. Falls back to the
 *  charcoal default for anything else — every caller passes a hex today. */
function toRgbTriple(color: string): [number, number, number] {
  const hex = color.trim().replace('#', '')
  const full = hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex
  if (full.length !== 6 || !/^[0-9a-f]{6}$/i.test(full)) return [31, 41, 55]
  const value = Number.parseInt(full, 16)
  return [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff]
}

function makeStars(width: number, height: number): Star[] {
  return Array.from({ length: Math.max(60, Math.floor(width * height * 0.00008)) }).map(() => ({
    x: Math.random() * width,
    y: Math.random() * height,
    r: Math.random() * 1.2 + 0.4,
    // Pick a stable alpha per star — varied brightness without animating it.
    alpha: Math.random() * 0.6 + 0.25,
  }))
}

function makeShootingStar(width: number, height: number): ShootingStar {
  const fromLeft = Math.random() < 0.5
  return {
    x: fromLeft ? -50 : width + 50,
    y: Math.random() * height * 0.4,
    vx: fromLeft ? 7 + Math.random() * 4 : -7 - Math.random() * 4,
    vy: 3 + Math.random() * 2,
    life: 0,
    maxLife: 60 + Math.random() * 30,
  }
}

function drawShootingStar(ctx: CanvasRenderingContext2D, star: ShootingStar, color: string): void {
  const t = 1 - star.life / star.maxLife
  const tail = 40 + t * 40
  const grad = ctx.createLinearGradient(
    star.x,
    star.y,
    star.x - star.vx * (tail / 8),
    star.y - star.vy * (tail / 8),
  )
  // Honor shootingColor/starColor. This used to hardcode the charcoal
  // default, so a shooting star flashed near-black across the cream
  // paper backdrop no matter what the theme asked for (2026-08-02).
  const [sr, sg, sb] = toRgbTriple(color)
  grad.addColorStop(0, `rgba(${sr},${sg},${sb},${0.55 * t})`)
  grad.addColorStop(1, `rgba(${sr},${sg},${sb},0)`)
  ctx.strokeStyle = grad
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(star.x, star.y)
  ctx.lineTo(star.x - star.vx * (tail / 8), star.y - star.vy * (tail / 8))
  ctx.stroke()
}

export default function Starfield({
  starColor = '#1f2937',
  shootingColor,
}: StarfieldProps = {}) {
  const [stars, setStars] = useState<Star[]>([])
  const starsRef = useRef<SVGSVGElement | null>(null)
  const shootingRef = useRef<HTMLCanvasElement | null>(null)
  const shootingColorRef = useRef(shootingColor ?? starColor)
  shootingColorRef.current = shootingColor ?? starColor
  // Home is kept mounted behind other places: no shooting stars while it is hidden.
  const routeActive = useRouteActivityBlock()

  useEffect(() => {
    const ground = starsRef.current
    const sky = shootingRef.current
    if (!ground || !sky || !routeActive) return
    const ctx = sky.getContext('2d')
    if (!ctx) return

    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    let reduced = media.matches
    const onMediaChange = (e: MediaQueryListEvent) => {
      reduced = e.matches
      // If the user just turned reduce-motion on, cancel any in-flight RAF
      // and any pending shooting-star timer.
      if (reduced) {
        stopRaf()
        clearShootTimer()
      } else {
        scheduleNextShoot()
      }
    }
    media.addEventListener?.('change', onMediaChange)

    let width = 0
    let height = 0
    let dpr = 1
    let shooting: ShootingStar[] = []
    let raf = 0
    let shootTimer: ReturnType<typeof setTimeout> | null = null
    let resting = false

    const stopRaf = () => {
      if (raf) {
        cancelAnimationFrame(raf)
        raf = 0
      }
      clearSky()
    }
    /** No star in flight: the second canvas is gone, and holds nothing. */
    const clearSky = () => {
      shooting = []
      sky.style.display = 'none'
      sky.width = sky.height = 1
    }
    const clearShootTimer = () => {
      if (shootTimer != null) {
        clearTimeout(shootTimer)
        shootTimer = null
      }
    }

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      width = ground.clientWidth
      height = ground.clientHeight
      setStars(makeStars(width, height))
    }

    const drawShootingStars = () => {
      shooting = shooting.filter(star => {
        star.x += star.vx
        star.y += star.vy
        star.life += 1

        drawShootingStar(ctx, star, shootingColorRef.current)

        return star.life < star.maxLife && star.y < height + 80
      })
    }

    const animate = () => {
      ctx.clearRect(0, 0, width, height)
      drawShootingStars()
      raf = shooting.length > 0 ? requestAnimationFrame(animate) : 0
      if (!raf) clearSky()
    }

    const spawnShootingStar = () => {
      if (reduced || document.hidden) return
      shooting.push(makeShootingStar(width, height))
      if (raf) return
      sky.style.display = ''
      sky.width = Math.max(1, Math.floor(width * dpr))
      sky.height = Math.max(1, Math.floor(height * dpr))
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      raf = requestAnimationFrame(animate)
    }

    const scheduleNextShoot = () => {
      clearShootTimer()
      if (reduced || resting) return
      const gap = SHOOT_MIN_GAP_MS + Math.random() * (SHOOT_MAX_GAP_MS - SHOOT_MIN_GAP_MS)
      shootTimer = setTimeout(() => {
        spawnShootingStar()
        scheduleNextShoot()
      }, gap)
    }

    resize()
    if (!reduced) scheduleNextShoot()

    // One in flight ends its way
    const stopResting = onUntouchedBlock(pictureRateBlock().restAfterMs, (next) => {
      resting = next
      if (resting) clearShootTimer()
      else if (!document.hidden) scheduleNextShoot()
    })

    // Pause everything while the window is hidden — no animation, no shoot
    // scheduling. Resume on visibility.
    const onVisibility = () => {
      if (document.hidden) {
        stopRaf()
        clearShootTimer()
      } else if (!reduced) {
        scheduleNextShoot()
      }
    }
    document.addEventListener('visibilitychange', onVisibility)

    const onResize = () => { stopRaf(); resize() }
    window.addEventListener('resize', onResize)

    return () => {
      stopResting()
      stopRaf()
      clearShootTimer()
      window.removeEventListener('resize', onResize)
      document.removeEventListener('visibilitychange', onVisibility)
      media.removeEventListener?.('change', onMediaChange)
    }
  }, [routeActive])

  // The stars are drawn with the page. A canvas would be a layer, which holds window-sized pictures
  // for as long as it is there and makes layers of what lies over it (weak-computers.md).
  return (
    <>
      <svg ref={starsRef} className="absolute inset-0 h-full w-full" fill={starColor} aria-hidden="true">
        {stars.map((star, i) => <circle key={i} cx={star.x} cy={star.y} r={star.r} fillOpacity={star.alpha} />)}
      </svg>
      <canvas ref={shootingRef} className="absolute inset-0 h-full w-full" style={{ display: 'none' }} aria-hidden="true" />
    </>
  )
}
