// A PDF of plain text, for the made-up papers: enough of the format for lines of text, raised
// powers and a few rules, and nothing else. The fonts are three every reader has.

export type PdfFont = 'serif' | 'bold' | 'italic' | 'sans'
export interface PdfPage { width: number; height: number; text: (x: number, y: number, text: string, options?: { size?: number; font?: PdfFont; right?: boolean }) => number; rule: (x1: number, y1: number, x2: number, y2: number, width?: number) => void; wash: (x: number, y: number, width: number, height: number) => void }

const FONTS: Record<PdfFont, [key: string, name: string]> = { serif: ['F1', 'Times-Roman'], bold: ['F2', 'Times-Bold'], italic: ['F3', 'Times-Italic'], sans: ['F4', 'Helvetica'] }
/** Times, from the space to the tilde, in thousandths. Helvetica is a little wider throughout. */
const WIDTHS = [
  250, 333, 408, 500, 500, 833, 778, 180, 333, 333, 500, 564, 250, 333, 250, 278, 500, 500, 500, 500, 500, 500, 500, 500,
  500, 500, 278, 278, 564, 564, 564, 444, 921, 722, 667, 667, 722, 611, 556, 722, 722, 333, 389, 722, 611, 889, 722, 722,
  556, 722, 667, 556, 611, 722, 722, 944, 722, 722, 611, 333, 278, 333, 469, 500, 333, 444, 500, 444, 500, 444, 333, 500,
  500, 278, 278, 500, 278, 778, 500, 500, 500, 500, 333, 389, 278, 500, 500, 722, 500, 500, 444, 480, 200, 480, 541,
]
export const widthOf = (text: string, size: number, font: PdfFont = 'serif') => ([...text].reduce((sum, char) => sum + (WIDTHS[char.charCodeAt(0) - 32] ?? 500), 0) / 1000) * size * (font === 'sans' ? 1.12 : 1)

const escape = (text: string) => text.replace(/[\\()]/g, char => `\\${char}`)
const n = (value: number) => String(Math.round(value * 100) / 100)

export function writePdf(draw: (newPage: () => PdfPage) => void, { width = 595, height = 842 } = {}): Uint8Array {
  const pages: string[][] = []
  draw(() => {
    const out: string[] = []
    pages.push(out)
    // Measured from the top, as a person would; the format measures from the bottom.
    const put = (x: number, y: number, text: string, size: number, font: PdfFont) => out.push(`BT /${FONTS[font][0]} ${n(size)} Tf ${n(x)} ${n(height - y)} Td (${escape(text)}) Tj ET`)
    return {
      width, height,
      /** `^{…}` is raised. Gives back where the text ends. */
      text(x, y, text, { size = 11.5, font = 'serif', right = false } = {}) {
        const parts = text.split(/(\^\{[^}]*\})/).filter(Boolean).map(part => (part.startsWith('^{') ? { text: part.slice(2, -1), size: size * 0.66, up: size * 0.36 } : { text: part, size, up: 0 }))
        const whole = parts.reduce((sum, part) => sum + widthOf(part.text, part.size, font), 0)
        let at = right ? x - whole : x
        for (const part of parts) {
          put(at, y - part.up, part.text, part.size, font)
          at += widthOf(part.text, part.size, font)
        }
        return at
      },
      rule: (x1, y1, x2, y2, line = 0.8) => { out.push(`${n(line)} w ${n(x1)} ${n(height - y1)} m ${n(x2)} ${n(height - y2)} l S`) },
      wash: (x, y, w, h) => { out.push(`q 1 0.95 0.66 rg ${n(x)} ${n(height - y - h)} ${n(w)} ${n(h)} re f Q`) },
    }
  })
  const fonts = Object.values(FONTS)
  const objects: string[] = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, at) => `${3 + fonts.length + at * 2} 0 R`).join(' ')}] >>`,
    ...fonts.map(([, name]) => `<< /Type /Font /Subtype /Type1 /BaseFont /${name} /Encoding /WinAnsiEncoding >>`),
    ...pages.flatMap((out, at) => {
      const stream = out.join('\n')
      return [
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Contents ${4 + fonts.length + at * 2} 0 R /Resources << /Font << ${fonts.map(([key], font) => `/${key} ${3 + font} 0 R`).join(' ')} >> >> >>`,
        `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
      ]
    }),
  ]
  let file = '%PDF-1.4\n'
  const starts = objects.map((object, at) => {
    const start = file.length
    file += `${at + 1} 0 obj\n${object}\nendobj\n`
    return start
  })
  const table = file.length
  file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${starts.map(start => `${String(start).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${table}\n%%EOF\n`
  // One byte a letter: the text above keeps to the letters of Latin-1.
  return Uint8Array.from(file, char => char.charCodeAt(0) & 0xff)
}
