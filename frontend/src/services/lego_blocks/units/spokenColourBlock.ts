/* A colour in words, for a swatch whose only name was its code: "Light red", "Dark blue". */

/** Where each hue begins, in degrees. */
const HUES: ReadonlyArray<readonly [from: number, name: string]> = [
  [0, 'red'], [16, 'orange'], [41, 'yellow'], [68, 'lime'], [100, 'green'], [156, 'teal'], [180, 'cyan'],
  [202, 'blue'], [226, 'indigo'], [250, 'violet'], [284, 'purple'], [312, 'pink'], [350, 'red'],
]

/** The code itself for what is not `#rrggbb`. */
export function spokenColourBlock(colour: string): string {
  const parts = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(colour.trim())
  if (!parts) return colour
  const [r, g, b] = parts.slice(1).map(part => parseInt(part, 16) / 255)
  const [most, least] = [Math.max(r, g, b), Math.min(r, g, b)]
  const light = (most + least) / 2
  const range = most - least
  const shade = light > 0.93 ? 'very light ' : light > 0.72 ? 'light ' : light < 0.25 ? 'very dark ' : light < 0.42 ? 'dark ' : ''
  let words: string
  if (light > 0.985) words = 'white'
  else if (light < 0.06) words = 'black'
  else if (range < 0.07 && range / (1 - Math.abs(2 * light - 1)) < 0.35) words = `${shade}grey`
  else {
    const hue = 60 * (most === r ? ((g - b) / range + 6) % 6 : most === g ? (b - r) / range + 2 : (r - g) / range + 4)
    words = `${shade}${HUES.filter(([from]) => hue >= from).pop()![1]}`
  }
  return words[0].toUpperCase() + words.slice(1)
}
