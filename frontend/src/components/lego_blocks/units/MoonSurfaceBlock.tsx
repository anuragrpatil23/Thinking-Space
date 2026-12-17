/* The moon's ground with its craters, at the bottom of what it is in: under the
   Home scene's figures, and under the still picture (MoonStillBlock). */

export const MOON_SURFACE_WIDTH_BLOCK = 520
export const MOON_SURFACE_HEIGHT_BLOCK = 110
/** The sky of the still pictures, the same in every theme. */
export const MOON_NIGHT_SKY_BLOCK = '#141c3d'

export default function MoonSurfaceBlock() {
  return (
    <svg
      width={MOON_SURFACE_WIDTH_BLOCK}
      height={MOON_SURFACE_HEIGHT_BLOCK}
      viewBox={`0 0 ${MOON_SURFACE_WIDTH_BLOCK} ${MOON_SURFACE_HEIGHT_BLOCK}`}
      style={{ position: 'absolute', left: 0, bottom: 0 }}
    >
      <ellipse cx={MOON_SURFACE_WIDTH_BLOCK / 2} cy={MOON_SURFACE_HEIGHT_BLOCK + 60} rx={MOON_SURFACE_WIDTH_BLOCK / 2} ry={MOON_SURFACE_HEIGHT_BLOCK} fill="#3f4459" />
      <ellipse cx={MOON_SURFACE_WIDTH_BLOCK / 2} cy={MOON_SURFACE_HEIGHT_BLOCK + 64} rx={MOON_SURFACE_WIDTH_BLOCK / 2 - 14} ry={MOON_SURFACE_HEIGHT_BLOCK - 6} fill="#4a4f66" />
      {/* craters */}
      <ellipse cx={110} cy={70} rx={26} ry={9} fill="#3a3f54" />
      <ellipse cx={110} cy={68} rx={26} ry={9} fill="#343950" />
      <ellipse cx={300} cy={92} rx={18} ry={6} fill="#3a3f54" />
      <ellipse cx={300} cy={90} rx={18} ry={6} fill="#343950" />
      <ellipse cx={420} cy={66} rx={22} ry={8} fill="#3a3f54" />
      <ellipse cx={420} cy={64} rx={22} ry={8} fill="#343950" />
    </svg>
  )
}
