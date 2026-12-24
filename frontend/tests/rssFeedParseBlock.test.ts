import { expect, it } from 'vitest'
import { parseRssFeedBlock } from '../src/services/lego_blocks/units/rssFeedParseBlock'

it('reads RSS: the title, the text without its tags, and the picture in the text', () => {
  const { title, items } = parseRssFeedBlock(`<rss version="2.0"><channel><title> Moon </title><item><title>Tides</title><link>https://e.com/1</link><guid>g1</guid>
    <pubDate>Mon, 21 Dec 2026 10:00:00 GMT</pubDate><description>&lt;p&gt;High &lt;img src="/a.png"&gt;water&lt;/p&gt;</description></item></channel></rss>`, 'moon')
  expect(title).toBe('Moon')
  expect(items).toHaveLength(1)
  expect(items[0]).toMatchObject({ feedId: 'moon', title: 'Tides', link: 'https://e.com/1', description: 'High water', imageUrl: 'https://e.com/a.png', read: false, tags: [] })
  expect(items[0].id.startsWith('moon::')).toBe(true)
})

it('reads the link of an Atom entry', () => {
  const { items } = parseRssFeedBlock(`<feed xmlns="http://www.w3.org/2005/Atom"><title>A</title><id>a</id><updated>2026-12-20T00:00:00Z</updated>
    <entry><id>e1</id><title>One</title><link href="https://e.com/e1"/><updated>2026-12-20T00:00:00Z</updated></entry></feed>`, 'a')
  expect(items[0]).toMatchObject({ title: 'One', link: 'https://e.com/e1', pubDate: '2026-12-20T00:00:00Z' })
})

it('takes the date of an RDF feed from Dublin Core', () => {
  const { items } = parseRssFeedBlock(`<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns="http://purl.org/rss/1.0/" xmlns:dc="http://purl.org/dc/elements/1.1/">
    <channel rdf:about="https://s.org"><title>S</title></channel><item rdf:about="https://s.org/1"><title>R</title><link>https://s.org/1</link><dc:date>2026-12-19T00:00:00Z</dc:date></item></rdf:RDF>`, 's')
  expect(items[0].pubDate).toBe('2026-12-19T00:00:00Z')
})

it('throws on text that is not a feed', () => {
  expect(() => parseRssFeedBlock('not a feed', 'x')).toThrow()
})
