// A PDF and a book, made up, in two editions: for looking at one that is replaced while it is open.
import JSZip from 'jszip'

/** `pages` pages, each with its edition and number. `padding` bytes nobody sees make it large. */
export function madeUpPdf(edition, pages, padding = 0) {
  const objects = ['<</Type/Catalog/Pages 2 0 R>>', '', '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>']
  const kids = []
  for (let page = 1; page <= pages; page += 1) {
    const words = `BT /F1 24 Tf 40 700 Td (Edition ${edition} page ${page}) Tj ET`
    kids.push(`${objects.length + 1} 0 R`)
    objects.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 600 800]/Contents ${objects.length + 2} 0 R/Resources<</Font<</F1 3 0 R>>>>>>`)
    objects.push(`<</Length ${words.length}>>stream\n${words}\nendstream`)
  }
  objects[1] = `<</Type/Pages/Kids[${kids.join(' ')}]/Count ${pages}>>`
  if (padding) objects.push(`<</Length ${padding}>>stream\n${'x'.repeat(padding)}\nendstream`)
  let text = '%PDF-1.4\n'
  const places = objects.map((body, at) => { const place = text.length; text += `${at + 1} 0 obj${body}endobj\n`; return place })
  const start = text.length
  text += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${places.map((place) => `${String(place).padStart(10, '0')} 00000 n \n`).join('')}`
  return Buffer.from(`${text}trailer<</Size ${objects.length + 1}/Root 1 0 R/ID[<00112233445566778899aabbccddeeff><00112233445566778899aabbccddee${String(edition).length}f>]>>\nstartxref\n${start}\n%%EOF\n`, 'latin1')
}

export async function madeUpEpub(edition, chapters) {
  const all = Array.from({ length: chapters }, (_, at) => at + 1)
  const page = (body) => `<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>Made up</title></head><body>${body}</body></html>`
  const files = {
    'META-INF/container.xml': '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
    'book.opf': `<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">made-up-book-1</dc:identifier><dc:title>Made up</dc:title><dc:language>en</dc:language></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>${all.map((n) => `<item id="c${n}" href="c${n}.xhtml" media-type="application/xhtml+xml"/>`).join('')}</manifest><spine>${all.map((n) => `<itemref idref="c${n}"/>`).join('')}</spine></package>`,
    'nav.xhtml': page(`<nav xmlns:epub="http://www.idpf.org/2007/ops" epub:type="toc"><ol>${all.map((n) => `<li><a href="c${n}.xhtml">Chapter ${n}</a></li>`).join('')}</ol></nav>`),
    ...Object.fromEntries(all.map((n) => [`c${n}.xhtml`, page(`<h1>Edition ${edition} chapter ${n}</h1><p>${'Words of a made-up book. '.repeat(30)}</p>`)])),
  }
  const zip = new JSZip()
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' })
  for (const [name, text] of Object.entries(files)) zip.file(name, text)
  return zip.generateAsync({ type: 'nodebuffer' })
}
