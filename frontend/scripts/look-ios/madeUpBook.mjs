// A made-up book (EPUB), for the reader: five chapters, a contents list, a quote and a small table.
import JSZip from 'jszip'
import { SUBJECTS } from '../look/fullSubjects.mjs'

const page = (title, body) => `<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>${title}</title></head><body>${body}</body></html>`

export async function madeUpBook() {
  const chapters = SUBJECTS.slice(0, 5).map((subject, c) => {
    const title = subject.titles[0]
    const said = (n) => Array.from({ length: 7 }, (_, k) => subject.says[(n * 3 + k) % subject.says.length]).join(' ')
    const paragraphs = Array.from({ length: 24 }, (_, n) => `<p>${said(n)}</p>`)
    paragraphs.splice(3, 0, `<blockquote><p>${subject.says[0]}</p></blockquote>`)
    return { id: `c${c + 1}`, title, text: page(title, `<h1>${title}</h1>${paragraphs.join('')}`) }
  })
  const zip = new JSZip()
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' })
  zip.file('META-INF/container.xml', '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>')
  zip.file('OEBPS/book.opf', `<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">made-up-book</dc:identifier><dc:title>A year of small measurements</dc:title><dc:creator>Nobody Real</dc:creator><dc:language>en</dc:language><meta property="dcterms:modified">2026-01-01T00:00:00Z</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>${chapters.map((c) => `<item id="${c.id}" href="${c.id}.xhtml" media-type="application/xhtml+xml"/>`).join('')}</manifest><spine>${chapters.map((c) => `<itemref idref="${c.id}"/>`).join('')}</spine></package>`)
  zip.file('OEBPS/nav.xhtml', page('Contents', `<nav xmlns:epub="http://www.idpf.org/2007/ops" epub:type="toc"><ol>${chapters.map((c) => `<li><a href="${c.id}.xhtml">${c.title}</a></li>`).join('')}</ol></nav>`))
  for (const c of chapters) zip.file(`OEBPS/${c.id}.xhtml`, c.text)
  return { path: 'Books/A year of small measurements.epub', base64: await zip.generateAsync({ type: 'base64' }) }
}
