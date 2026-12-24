// The made-up vault with a life in it: `npm run look -- … --vault full`. A page is only half judged when it is
// empty, so this holds a year of notes, tables, pictures and drawings, four months of AI sessions with their
// usage, a feed with read and unread, books half read with highlights, a Home board, and some of what the
// reference tabs keep. All of it is invented (fullSubjects.mjs), the same on every run, and ends on the look
// tool's fixed morning. A private tab's own files come on top with --add-files, as always.
import { deflateSync } from 'node:zlib'
import { makeAiActivityCache } from './aiActivityFixture.mjs'
import { makeFixtureVault } from './fixtureVault.mjs'
import { OUTLETS, SUBJECTS } from './fullSubjects.mjs'

const DAY = 86_400_000
const INSTALL = 'abcdef12'

function seeded(seed) {
  let s = seed
  return () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648
}
const two = (n) => String(n).padStart(2, '0')
const dayOf = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}` }
const uuidOf = (n) => `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const slug = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const note = (fields, body) => `---\n${Object.entries(fields).filter(([, v]) => v !== undefined && v !== null).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join('\n')}\n---\n\n${body.trim()}\n`

// ── Pictures: a hill, a sun and a sky, drawn point by point into a real PNG
const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
const crc = (bytes) => { let c = 0xffffffff; for (const b of bytes) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
function png(width, height, at) {
  const rows = Buffer.alloc((width * 3 + 1) * height)
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) rows.set(at(x / width, y / height), y * (width * 3 + 1) + 1 + x * 3)
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]); const out = Buffer.alloc(body.length + 8)
    out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc(body), body.length + 4)
    return out
  }
  const head = Buffer.alloc(13); head.writeUInt32BE(width, 0); head.writeUInt32BE(height, 4); head.set([8, 2, 0, 0, 0], 8)
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]).toString('base64')
}
const SKIES = [[[250, 214, 165], [120, 150, 190]], [[190, 220, 235], [70, 110, 160]], [[244, 190, 180], [90, 80, 140]], [[225, 232, 210], [110, 150, 130]]]
const scene = (n, width = 640, height = 400) => png(width, height, (x, y) => {
  const [low, high] = SKIES[n % SKIES.length]
  for (let hill = 2; hill >= 0; hill--) {
    if (y > 0.52 + hill * 0.13 + 0.07 * Math.sin(x * (5 + hill * 2) + n + hill * 2)) return high.map((c) => Math.round(c * (0.85 - hill * 0.22)))
  }
  if ((x - 0.25 - 0.12 * (n % 5)) ** 2 * 2.56 + (y - 0.26) ** 2 < 0.004) return [255, 246, 220]
  return high.map((c, i) => Math.round(c + (low[i] - c) * Math.min(1, y * 1.6)))
})

// ── A PDF of several pages, with words a person could mark
function pdf(pages) {
  const objects = ['<</Type/Catalog/Pages 2 0 R>>', `<</Type/Pages/Kids[${pages.map((_, i) => `${4 + i * 2} 0 R`).join(' ')}]/Count ${pages.length}>>`, '<</Type/Font/Subtype/Type1/BaseFont/Times-Roman>>']
  pages.forEach(({ title, lines }, i) => {
    const words = [`BT /F1 20 Tf 72 700 Td (${title}) Tj ET`, ...lines.map((line, at) => `BT /F1 12 Tf 72 ${660 - at * 19} Td (${line}) Tj ET`), `BT /F1 10 Tf 300 40 Td (${i + 1}) Tj ET`].join('\n')
    objects.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents ${5 + i * 2} 0 R/Resources<</Font<</F1 3 0 R>>>>>>`, `<</Length ${words.length}>>stream\n${words}\nendstream`)
  })
  let out = '%PDF-1.4\n'
  const starts = objects.map((body, i) => { const at = out.length; out += `${i + 1} 0 obj${body}endobj\n`; return at })
  const xref = out.length
  return `${out}xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${starts.map((at) => `${String(at).padStart(10, '0')} 00000 n \n`).join('')}trailer<</Size ${objects.length + 1}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF\n`
}
const wrap = (text, width = 82) => text.split(' ').reduce((lines, word) => { const last = lines[lines.length - 1]; if ((last + word).length > width) lines.push(word); else lines[lines.length - 1] = last ? `${last} ${word}` : word; return lines }, [''])

// ── A drawing, as the app and Obsidian keep one
function drawing(names) {
  const base = { angle: 0, strokeColor: '#1e1e1e', backgroundColor: 'transparent', fillStyle: 'solid', strokeWidth: 2, strokeStyle: 'solid', roughness: 1, opacity: 100, groupIds: [], frameId: null, roundness: { type: 3 }, seed: 7, version: 2, versionNonce: 9, isDeleted: false, boundElements: [], updated: 1, link: null, locked: false }
  const fills = ['#a5d8ff', '#b2f2bb', '#ffec99', '#ffc9c9', '#d0bfff']
  const elements = names.flatMap((name, i) => {
    const x = (i % 3) * 300, y = Math.floor(i / 3) * 190, id = `box${i}`
    return [
      { ...base, id, type: 'rectangle', x, y, width: 220, height: 90, backgroundColor: fills[i % 5], boundElements: [{ type: 'text', id: `word${i}` }] },
      { ...base, id: `word${i}`, type: 'text', x: x + 15, y: y + 32, width: 190, height: 25, roundness: null, text: name, rawText: name, originalText: name, fontSize: 20, fontFamily: 1, textAlign: 'center', verticalAlign: 'middle', containerId: id, lineHeight: 1.25, baseline: 18 },
      ...(i % 3 < 2 && i + 1 < names.length ? [{ ...base, id: `line${i}`, type: 'arrow', x: x + 228, y: y + 45, width: 64, height: 0, points: [[0, 0], [64, 0]], lastCommittedPoint: null, startBinding: null, endBinding: null, startArrowhead: null, endArrowhead: 'arrow' }] : []),
    ]
  })
  const scene = { type: 'excalidraw', version: 2, source: 'made-up', elements, appState: { gridSize: null, viewBackgroundColor: '#ffffff' }, files: {} }
  return `---\n\nexcalidraw-plugin: parsed\ntags: [excalidraw]\n\n---\n\n# Excalidraw Data\n\n## Text Elements\n${names.map((name, i) => `${name} ^word${i}`).join('\n\n')}\n\n%%\n## Drawing\n\`\`\`json\n${JSON.stringify(scene)}\n\`\`\`\n%%\n`
}

/** The one-of-each notes and files of the small vault that a full one keeps too. */
const KEPT = /^(Every shape\.md|Garden plan\.md|Files\/)/

export const PROJECTS_FILE = '.thinking-space/projects.json'
/** The made-up person's projects, as Settings keeps them. */
export const fullProjects = () => SUBJECTS.map((subject, s) => ({ uuid: uuidOf(900_000 + s), key: subject.project, name: subject.project.replace('-', ' '), mission: subject.says[s], description: '', roots: [`Projects/${subject.project}`] }))

/** @returns {{ path: string, text?: string, base64?: string, at?: number }[]} `at`: when it was last changed, for the pages that order by it. */
export function makeFullVault(now = new Date('2026-12-18T09:00:00').getTime()) {
  const rnd = seeded(23)
  const pick = (list) => list[Math.floor(rnd() * list.length)]
  const some = (list, n) => { const left = [...list]; return Array.from({ length: Math.min(n, left.length) }, () => left.splice(Math.floor(rnd() * left.length), 1)[0]) }
  const files = makeFixtureVault('small').filter((file) => KEPT.test(file.path)).map((file) => ({ ...file, at: now - 200 * DAY }))
  const put = (path, text, at = now - 90 * DAY) => files.push({ path, text, at })
  const today = new Date(now).setHours(0, 0, 0, 0)
  let ids = 0

  // ── Notes: each subject's folder, spread over the year, linked to one another
  const written = []
  SUBJECTS.forEach((subject, s) => {
    const home = `Areas/${s + 1} ${subject.folder}`
    for (let n = 0; n < 5; n++) files.push({ path: `${home}/Pictures/${subject.key}-${n + 1}.png`, base64: scene(s * 3 + n), at: now - (n * 40 + s) * DAY })
    for (let i = 0; i < 40; i++) {
      const round = Math.floor(i / 10)
      const title = subject.titles[i % 10] + (round ? `, ${['', 'again', 'a second look', 'the short version'][round]}` : '')
      const at = today - Math.floor(((i * 37 + s * 11) % 350) * DAY) + (8 + (i % 12)) * 3600_000
      const paragraph = () => some(subject.says, 3 + Math.floor(rnd() * 2)).join(' ')
      const parts = [`# ${title}`, paragraph()]
      if (i % 3 === 0) parts.push('## What I tried', ...some(subject.says, 4).map((line) => `- ${line}`).join('\n').split('\n\n'), paragraph())
      if (i % 4 === 1) parts.push('## Measured', `| Date | Place | Reading | Change | Note |\n|---|---|---:|---:|---|\n${Array.from({ length: 5 + (i % 7) }, (_, k) => `| ${dayOf(at - k * 7 * DAY)} | ${pick(['North side', 'By the wall', 'The barn', 'Lower field', 'Hall'])} | ${(rnd() * 90 + 10).toFixed(1)} | ${rnd() > 0.5 ? '+' : '−'}${(rnd() * 9).toFixed(1)} | ${pick(['as expected', 'after rain', 'checked twice', 'wind from the east', 'late start'])} |`).join('\n')}`)
      if (i % 5 === 2) parts.push(`![[Pictures/${subject.key}-${1 + (i % 5)}.png]]`, paragraph())
      if (i % 6 === 4) parts.push('## To do', some(subject.says, 3).map((line, k) => `- [${k ? ' ' : 'x'}] ${line}`).join('\n'))
      if (i % 9 === 7) parts.push(`> [!note] Worth keeping\n> ${pick(subject.says)}`)
      parts.push('## What it comes to', paragraph())
      if (written.length > 3) parts.push(`See also ${some(written, 2).map((one) => `[[${one.title}]]`).join(' and ')}.`)
      const uuid = uuidOf(++ids)
      const path = `${home}/${title}.md`
      written.push({ title, path, uuid, at, subject })
      put(path, note({ uuid, title, created: dayOf(at), tags: [subject.tag, pick(['idea', 'result', 'question', 'method'])] }, parts.join('\n\n')), at)
    }
    put(`${home}/${subject.folder} at a glance.excalidraw.md`, drawing(subject.titles.slice(0, 8).map((t) => t.split(' ').slice(0, 3).join(' '))), now - (s * 9 + 2) * DAY)
  })

  // ── A journal, most days of the year
  for (let back = 0; back < 365; back++) {
    if (back && (back * 7) % 10 < 3) continue
    const at = today - back * DAY + 21 * 3600_000 * (back ? 1 : 0.36)
    const about = some(SUBJECTS, 3)
    put(`Journal/${dayOf(at).slice(0, 7)}/${dayOf(at)}.md`, note({ uuid: uuidOf(++ids), title: dayOf(at), created: dayOf(at), tags: ['journal'], mood: pick(['calm', 'curious', 'tired', 'pleased', 'restless']) }, `# ${new Date(at).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}\n\n${about.map((subject) => pick(subject.says)).join(' ')}\n\n${pick(about[0].says)}`), Math.min(at, now))
  }

  // ── Projects held in YAML, and what the AI page calls them
  SUBJECTS.forEach((subject, s) => {
    const at = now - s * 5 * DAY
    put(`Projects/${subject.project}/${subject.folder}.md`, note({ uuid: uuidOf(++ids), key: subject.key, title: `${subject.folder}, this year`, node_type: 'project', status: 'active', created: '2026-01-06' }, `# ${subject.folder}, this year\n\n${some(subject.says, 4).join(' ')}`), at)
    subject.titles.forEach((title, i) => put(`Projects/${subject.project}/Step ${i + 1}, ${title}.md`, note({ uuid: uuidOf(++ids), key: `${subject.key}-${i + 1}`, title, node_type: 'task', status: ['done', 'done', 'active', 'backlog'][i % 4], parent: subject.key, created: dayOf(at - i * 12 * DAY) }, `# ${title}\n\n${some(subject.says, 3).join(' ')}`), at - i * 12 * DAY))
  })
  put(PROJECTS_FILE, JSON.stringify({ version: 1, projects: fullProjects() }))

  // ── Four months of AI sessions with their usage, and the last days' summaries
  const { files: sessions, rows } = makeAiActivityCache({ days: 125, perDay: 14, end: new Date(now) })
  for (const [path, text] of Object.entries(sessions)) put(path, text)
  for (const row of rows.filter((one) => Date.parse(one.startedIso) > now - 10 * DAY && one.source === 'claude-code')) {
    const subject = SUBJECTS.find((one) => one.project === row.project) ?? pick(SUBJECTS)
    const ms = Date.parse(row.endedIso) - Date.parse(row.startedIso)
    put(`ai-activity/sessions/${row.project}/${row.sessionId}.md`, note({ schemaVersion: 1, projectId: row.project, sessionId: row.sessionId, path: row.path, date: dayOf(Date.parse(row.startedIso)), source: row.source, startedIso: row.startedIso, endedIso: row.endedIso, hadClear: row.hadClear, ...(row.actor ? { actor: row.actor } : {}), msgCount: row.userMsgCount, durationMs: ms, activeDurationMs: row.activeDurationMs, model: 'claude-haiku-5-5', generator: 'claude-cli', thinking: false, inputHash: 'made-up', generatedAt: row.endedIso, title: row.topic, filesWritten: row.touchedPaths, undertaking: [`undertaking-${subject.key}-${row.userMsgCount % 8}`] }, `# ${row.topic}\n\n${some(subject.says, 2).join(' ')}`), Date.parse(row.endedIso))
  }

  // ── What was read here: sittings with notes, drawings and a book
  const book = 'Books/The shape of the shore.pdf'
  put(book, pdf(Array.from({ length: 24 }, (_, i) => ({ title: i ? `${i}. ${SUBJECTS[i % 8].titles[i % 10]}` : 'The shape of the shore', lines: Array.from({ length: 5 }, (_, k) => [...wrap(some(SUBJECTS[(i + k) % 8].says, 3).join(' ')), '']).flat().slice(0, 30) }))), now - 20 * DAY)
  const sittings = new Map()
  for (let back = 60; back >= 0; back--) {
    for (let n = 0; n < 1 + (back % 3); n++) {
      const kind = n === 1 && back % 4 === 0 ? 'draw' : back % 5 === 0 ? 'pdf' : 'md'
      const read = pick(written)
      const filePath = kind === 'pdf' ? book : kind === 'draw' ? `Areas/${1 + (back % 8)} ${SUBJECTS[back % 8].folder}/${SUBJECTS[back % 8].folder} at a glance.excalidraw.md` : read.path
      const startMs = today - back * DAY + (back ? 19 + n : 7 + n * 0.6) * 3600_000
      const activeMs = Math.floor((6 + rnd() * 35) * 60_000)
      const source = `reading-${kind}`
      const where = kind === 'pdf' ? { kind: 'pdf', pages: [0, 1, 2].map((k) => ({ page: Math.min(24, 15 - Math.floor(back / 5) + k), activeMs: Math.floor(activeMs / 3) })), maxPage: 17 - Math.floor(back / 5) } : kind === 'md' ? { kind: 'scroll', max: 0.4 + rnd() * 0.6 } : undefined
      const record = { key: `${source}|${filePath}|${startMs}`, source, filePath, title: filePath.split('/').pop().replace(/(\.excalidraw)?\.(md|pdf)$/, ''), method: 'measured', startMs, endMs: Math.floor(startMs + activeMs * 1.3), activeMs, recordedAt: startMs + activeMs * 2, where }
      sittings.set(dayOf(startMs), [...(sittings.get(dayOf(startMs)) ?? []), record])
    }
  }
  for (const [day, records] of sittings) put(`ai-activity/raw-sessions/thinkingspace/reading/${day}.${INSTALL}.jsonl`, records.map((r) => JSON.stringify(r)).join('\n') + '\n')
  put(`.thinking-space/reading-positions/${INSTALL}.json`, JSON.stringify({ [book]: { page: 15, offset: 0.3, at: now - DAY } }))

  // ── Highlights in twelve notes and the book, some with a remark, some looked at again
  const reviews = new Map()
  const highlight = (source, marks) => {
    put(`reading/highlights/${source.id}/${INSTALL}.json`, `{"v":1,"source":${JSON.stringify(source)},"marks":{\n${Object.entries(marks).map(([id, mark]) => `${JSON.stringify(id)}:${JSON.stringify(mark)}`).join(',\n')}\n}}\n`)
    for (const [id, mark] of Object.entries(marks)) if (rnd() < 0.4) { const at = Math.min(mark.at + 2 * DAY, now - DAY); reviews.set(dayOf(at), [...(reviews.get(dayOf(at)) ?? []), { key: `${source.id}/${id}`, at, grade: rnd() < 0.8 ? 'keep' : 'less' }]) }
  }
  const markId = (at, n) => `01MADEUP${String(Math.floor(at / 1000)).padStart(11, '0')}${String(n).padStart(7, '0')}`
  const marksOf = (says, count, loc) => Object.fromEntries(some(says, count).map((quote, n) => { const at = today - Math.floor(3 + rnd() * 80) * DAY + 20 * 3600_000; return [markId(at, ++ids), { kind: 'text', style: n % 4 === 3 ? 'underline' : 'highlight', at, upd: at, quote, loc: loc(n), pos: (n + 1) / (count + 1), where: pick(['What I tried', 'Measured', 'What it comes to']), color: ['yellow', 'green', 'blue', 'pink'][n % 4], ...(n % 3 === 0 ? { note: pick(['This is the whole argument.', 'Try it the other way round.', 'Ask about this one.']) } : {}), del: 0 }] }))
  for (const read of written.filter((_, i) => i % 27 === 0)) highlight({ id: `markdown-${read.uuid}`, kind: 'markdown', path: read.path, title: read.title }, marksOf(read.subject.says, 3 + Math.floor(rnd() * 4), () => ({})))
  highlight({ id: 'pdf-the-shape-of-the-shore', kind: 'pdf', path: book, title: 'The shape of the shore' }, marksOf(SUBJECTS.flatMap((one) => one.says), 14, (n) => ({ page: 1 + n })))
  for (const [day, events] of reviews) put(`reading/review/${day}.${INSTALL}.jsonl`, events.map((event) => JSON.stringify(event)).join('\n') + '\n')

  // ── The feed: six weeks, the older ones read, some kept
  put('.thinking-space/preferences/rss-feeds.json', JSON.stringify({ schemaVersion: 1, groups: [['group-news', 'News'], ['group-nature', 'Nature'], ['group-science', 'Science']].map(([id, name]) => ({ id, name, parentGroupId: null })), feeds: OUTLETS.map((one) => ({ id: one.id, url: `https://${one.host}/feed.xml`, title: one.title, groupId: one.group, fetchedExternally: true, inMergedViews: 'show' })), presetTags: ['read later', 'for the garden', 'tell the choir'], tagColors: {} }, null, 2))
  OUTLETS.forEach((outlet, o) => {
    for (let n = 0; n < 66; n++) {
      const back = Math.floor(n * 0.62)
      const at = new Date(today - back * DAY + (back ? 6 + ((n * 5 + o * 3) % 15) : 5 + (n + o) * 0.4) * 3600_000)
      const hash = `made${o}${String(n).padStart(4, '0')}`
      const read = back > 3 || (back > 0 && rnd() < 0.5)
      const head = outlet.heads[n % 5] + (n >= 5 ? `, ${pick(['week by week', 'and what came after', 'a year on', 'in pictures', 'the short account', 'as the neighbours tell it'])}` : '')
      const says = SUBJECTS[(o * 2 + n) % 8].says
      const hue = (o * 70 + n * 23) % 360
      const imageUrl = n % 3 === 0 ? `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="hsl(${hue} 45% 78%)"/><circle cx="${140 + (n * 53) % 360}" cy="120" r="46" fill="hsl(${hue} 60% 94%)"/><path d="M0 260 Q160 ${170 + (n % 5) * 14} 330 250 T640 220 V360 H0Z" fill="hsl(${hue} 35% 45%)"/></svg>`)}` : null
      put(`.thinking-space/rss-feeds/${outlet.id}/${hash}.md`, note({ id: `${outlet.id}::${hash}`, feedId: outlet.id, feedTitle: outlet.title, title: head, link: `https://${outlet.host}/${slug(head)}-${n}`, pubDate: at.toISOString(), imageUrl, fetchedAt: at.toISOString(), read, viewedAt: read ? at.toISOString() : null, dismissedAt: null, tags: n % 17 === 4 ? ['read later'] : [], keep: n % 17 === 4, important: n % 23 === 6, textInCache: true, ...(back < 12 ? { aiSummary: some(says, 2).join(' '), aiSummaryModel: 'claude-haiku-5-5', aiSummaryVersion: 2, aiSummaryAt: at.toISOString(), aiStoryKey: `${outlet.title}; ${head.toLowerCase()}` } : {}) }, Array.from({ length: 5 }, () => some(says, 4).join(' ')).join('\n\n')), at.getTime())
    }
  })

  // ── Home: the board, its cards beside the welcome picture (HomeCanvasOrch puts that at 2250, 1700), and the year in numbers as the desktop keeps them for the phone
  const tile = (id, x, y, w, h, more, back) => ({ id, x, y, w, h, locked: false, createdAt: now - back * DAY, updatedAt: now - back * DAY, ...more })
  put('.thinking-space/home-canvas.json', JSON.stringify({ version: 1, tiles: [
    tile('t1', 1420, 1120, 280, 220, { type: 'post-it', color: 'yellow', text: 'Before the frost\n\n- lift the last beans\n- wrap the plum\n- empty the water butt' }, 1),
    tile('t2', 1420, 1370, 280, 200, { type: 'post-it', color: 'blue', text: 'Slack water is eleven minutes, not twenty. Say so in the table.' }, 3),
    tile('t3', 2800, 1120, 340, 300, { type: 'note', filePath: written[4].path, color: 'green' }, 2),
    tile('t4', 2800, 1450, 340, 260, { type: 'note', filePath: written[52].path }, 6),
    tile('t5', 1420, 1600, 280, 200, { type: 'post-it', color: 'pink', text: 'Ask the altos to wait for the piano. Kindly.' }, 5),
    tile('t6', 1110, 1250, 280, 200, { type: 'post-it', color: 'green', text: 'Six boxes face the road. Turn them in February, before anyone moves in.' }, 9),
    tile('t7', 1110, 1480, 280, 200, { type: 'post-it', color: 'orange', text: 'Rye: a third at most.\nWater: weigh it.' }, 14),
  ] }))
  const days = Array.from({ length: 365 }, (_, i) => { const at = today - (364 - i) * DAY; return { date: dayOf(at), files_modified: Math.floor(rnd() * (new Date(at).getDay() % 6 ? 14 : 5)), insights_logged: rnd() < 0.3 ? 1 : 0, memorized_sessions: rnd() < 0.2 ? 1 : 0 } })
  const sum = (key) => days.reduce((n, day) => n + day[key], 0)
  const changed = files.filter((file) => file.at >= today && !file.path.startsWith('.') && !file.path.startsWith('ai-activity')).map((file) => ({ path: file.path, section: file.path.split('/')[0], size_bytes: 900, timestamp: new Date(file.at).toISOString() }))
  put('.thinking-space/home-snapshot.json', JSON.stringify({ version: 1, generated_at: new Date(now).toISOString(), generated_on: 'electron', generated_for_date: dayOf(now),
    dashboard_365d: { days, totals: { files_modified: sum('files_modified'), insights_logged: sum('insights_logged'), memorized_sessions: sum('memorized_sessions') }, highlights: { mostRecentInsight: { date: dayOf(now - DAY), text: SUBJECTS[1].says[3], filePath: written[41].path }, mostRecentMemorized: null, todayInsightsCount: 1, todayMemorizedCount: 0 } },
    today: { date: dayOf(now), created: changed, modified: changed, created_count: changed.length, modified_count: changed.length, sections: {} } }))

  // ── What three of the reference tabs keep: a number a day, plants, books
  const weights = Array.from({ length: 200 }, (_, i) => `row-${i},${dayOf(today - (199 - i) * DAY)},${(74 - i * 0.017 + Math.sin(i / 6) * 0.5 + rnd() * 0.5).toFixed(1)},${i % 19 === 7 ? 'after a long walk' : ''}`).filter((_, i) => i % 11 !== 5)
  put('personal-tabs/starter-daily-log/weight.csv', `id,day,kg,note\n${weights.join('\n')}\n`)
  for (const [i, [name, room, every]] of [['Boston fern', 'Kitchen', 5], ['Rubber plant', 'Hall', 9], ['Basil', 'Kitchen', 2], ['Snake plant', 'Bedroom', 21], ['Peace lily', 'Study', 6], ['Aloe', 'Study', 18]].entries()) {
    const id = `${slug(name)}-${i}a${i}b`
    const folder = `personal-tabs/starter-plants/plants/${id}`
    put(`${folder}/${id}.md`, note({ title: name, room, every_days: every, created: '2026-05-02T09:00:00Z' }, pick(SUBJECTS[0].says)))
    put(`${folder}/watering.csv`, `id,day,note\n${Array.from({ length: 12 }, (_, k) => `row-${k},${dayOf(today - (11 - k) * every * DAY - (i % 4) * DAY)},`).join('\n')}\n`)
    put(`${folder}/care.md`, `### ${dayOf(today - 60 * DAY)}\n${SUBJECTS[0].says[i]}\n\n### ${dayOf(today - 12 * DAY)}\n${SUBJECTS[0].says[7 - i]}\n`)
  }
  for (const [i, [title, author, pages]] of [['The Shape of the Shore', 'Ilse Varrow', 312], ['Nine Loaves', 'Tomas Eide', 188], ['A Field Guide to Silence', 'Mirra Oduya', 240], ['The Clock in the Lighthouse', 'Per Aldane', 416], ['Letters Never Sent', 'Ilse Varrow', 204], ['Small Winds', 'Hana Brisk', 156], ['The Bridge Opened by Hand', 'Joss Keller', 298], ['What Owls Know', 'Mirra Oduya', 330], ['The Long Exposure', 'Per Aldane', 275], ['Salt After the Rest', 'Tomas Eide', 142]].entries()) {
    const status = ['reading', 'done', 'to-read'][i % 3]
    put(`personal-tabs/starter-reading-list/books/${slug(title)}-${i}k${i}.md`, note({ title, author, status, pages, ...(status === 'done' ? { finished: dayOf(now - i * 19 * DAY) } : {}), tags: [pick(SUBJECTS).tag], ...(i > 2 ? { led_by: `${slug('The Shape of the Shore')}-0k0` } : {}), created: '2026-08-01T09:00:00Z' }, pick(SUBJECTS[i % 8].says)))
  }
  return files
}
