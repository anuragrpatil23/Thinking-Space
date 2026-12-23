// A made-up vault, the same every time: what `npm run look` and the measuring scripts open, so a
// screenshot or a number taken today can be compared with one taken next week, and nothing ever
// touches a real vault. Everything is generated here; nothing is copied from anyone's notes.
//
//   small  about 80 notes: nested and numbered folders, a project tree in YAML, every markdown
//          shape a note can hold. What a person's vault looks like, at a glance.
//   lived  the small one plus 5,000 notes as a few years leave them: in some 200 folders, 1 to 12 KB
//          each, linked to one another, and one long note. For the measuring on a slow machine.
//   big    the small one plus 500, 2,000 and 5,000 notes in three folders, for speed.

const WORDS = ('moon crater orbit dust tide rover signal harbour window garden letter paper engine valley river '
  + 'stone market music winter summer bridge copper lantern harvest pattern method result question answer '
  + 'reason measure theory volume margin ledger').split(' ')

/** A small seeded random, so the same vault comes out every time. */
function seeded(seed) {
  let s = seed
  return () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648
}

function sentence(rnd, n) {
  const out = []
  for (let i = 0; i < n; i++) out.push(WORDS[Math.floor(rnd() * WORDS.length)])
  const s = out.join(' ')
  return s[0].toUpperCase() + s.slice(1) + '.'
}

const frontmatter = (fields) => `---\n${Object.entries(fields).filter(([, v]) => v !== undefined).map(([k, v]) => `${k}: ${v}`).join('\n')}\n---\n`

/** Every markdown shape the editor draws, in one note. */
const SHOWCASE = `# Every shape a note can hold

A paragraph with **bold**, *italic*, \`code\`, a [[Garden plan]] link and a [web link](https://example.com).

## Lists

- An item
  - A nested item
- [ ] Something to do
- [x] Something done

1. First
2. Second

## A table

| Planet | Moons |
|---|---|
| Mars | 2 |
| Jupiter | 95 |

## Code

\`\`\`ts
const orbit = (radius: number) => 2 * Math.PI * radius
\`\`\`

> A quote, set apart.

---

$E = mc^2$, and a callout:

> [!note]
> Callouts are drawn as boxes.
`

/**
 * A made-up Claude usage log for the AI activity page's Plan usage section:
 * four weeks of weekly-limit readings, the middle one wiped early at 93% and
 * filled again, so a week's total passes 100%. Placed around today, because
 * the page shows a range ending today.
 */
function usageLog() {
  const WEEK = 7 * 24 * 3600
  const end = new Date()
  end.setHours(0, 30, 0, 0)
  end.setDate(end.getDate() + ((7 - end.getDay()) % 7 || 7)) // the coming Sunday, 00:30
  const thisWeekEnds = Math.floor(end.getTime() / 1000)
  const now = Math.floor(Date.now() / 1000)
  const rows = []
  let cost = 0
  const week = (endsAt, path) => {
    const sid = `fixture-${endsAt}`
    path.forEach(([hours, pct]) => {
      const t = endsAt - WEEK + hours * 3600
      if (t > now) return
      cost += 1.5
      rows.push({ t, p: 'claude', sid, fh: null, fhr: null, sd: pct, sdr: endsAt, cost, model: 'claude-opus-5-5' })
    })
  }
  const steady = (from, to, startHour, hours) =>
    Array.from({ length: hours / 4 + 1 }, (_, i) => [startHour + i * 4, Math.round(from + ((to - from) * i * 4) / hours)])
  week(thisWeekEnds - 3 * WEEK, [[1, 0], ...steady(2, 70, 10, 120)]) // the earliest on record: shown without a total
  week(thisWeekEnds - 2 * WEEK, [[1, 0], ...steady(2, 100, 10, 140)])
  // Wiped early: the same session reads low twice, which is how the history tells a wipe from a stale reading.
  week(thisWeekEnds - WEEK, [[1, 0], ...steady(2, 93, 10, 80), [94, 0], [95, 1], ...steady(4, 98, 99, 60)])
  week(thisWeekEnds, [[1, 0], ...steady(2, 60, 10, 140)])
  return rows.map((row) => JSON.stringify(row)).join('\n') + '\n'
}

/**
 * The vault as a list of files. Paths use "/"; text is UTF-8.
 * @param {'small' | 'lived' | 'big'} size
 * @returns {{ path: string, text: string }[]}
 */
export function makeFixtureVault(size = 'small') {
  const rnd = seeded(7)
  const files = []
  const put = (path, text) => files.push({ path, text })
  let day = 0
  const date = () => `2026-${String(1 + (day % 11)).padStart(2, '0')}-${String(1 + (day++ % 27)).padStart(2, '0')}`

  // A project tree held in YAML `parent` fields, spread across folders: hierarchy is not folders.
  put('Projects/Moon base/Moon base.md', frontmatter({ key: 'moon-base', title: 'Moon base', node_type: 'project', status: 'active', created: date() }) + '# Moon base\n\n' + sentence(rnd, 30) + '\n')
  for (let i = 1; i <= 6; i++) {
    put(`Projects/Moon base/Step ${i}.md`, frontmatter({ key: `moon-step-${i}`, title: `Step ${i}`, node_type: 'task', status: ['active', 'done', 'backlog'][i % 3], parent: 'moon-base', created: date() }) + `# Step ${i}\n\n${sentence(rnd, 20)}\n`)
  }
  put('Inbox/Loose idea about tides.md', frontmatter({ key: 'tide-idea', title: 'Loose idea about tides', parent: 'moon-base', created: date() }) + '# Loose idea about tides\n\n' + sentence(rnd, 25) + '\n')

  // Numbered folders, as the explorer shows them with a number on the folder.
  const areas = ['Understanding', 'Pictures', 'Books', 'Letters', 'Research', 'Engineering', 'Journal', 'Travel', 'Music', 'Garden']
  areas.forEach((area, at) => {
    for (let i = 1; i <= 4; i++) {
      put(`Areas/${at + 1} ${area}/${area} note ${i}.md`, frontmatter({ title: `${area} note ${i}`, tags: `[${WORDS[at]}, ${WORDS[at + i]}]`, created: date() }) + `# ${area} note ${i}\n\n${sentence(rnd, 40)}\n\n${sentence(rnd, 25)}\n`)
    }
  })

  put('Garden plan.md', frontmatter({ title: 'Garden plan', created: date() }) + '# Garden plan\n\nRows of beans by the wall; see [[Every shape]].\n')
  put('Every shape.md', frontmatter({ title: 'Every shape', created: date() }) + SHOWCASE)
  put('Journal/2026-12-18.md', frontmatter({ title: '2026-12-18', created: '2026-12-18' }) + '# Friday\n\n' + sentence(rnd, 60) + '\n')
  // One of each other kind a vault holds: an image, a PDF, and a file the app cannot show.
  files.push({ path: 'Files/Moon.png', base64: 'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAH0lEQVR4nGNkYPjPQApgIkn1qIZRDaMaRjWMahjVAAD3SAEfvJ/jZQAAAABJRU5ErkJggg==' })
  put('Files/A page.pdf', `%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 120]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj\n4 0 obj<</Length 46>>stream\nBT /F1 24 Tf 30 50 Td (A page of moon) Tj ET\nendstream endobj\n5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n`)
  put('Files/Archive.zip', 'PK not really a zip')
  put('ai-activity/raw-sessions/claude/usage/fixture.jsonl', usageLog())
  put('README.md', '# The made-up vault\n\nGenerated by frontend/scripts/look/fixtureVault.mjs. Nothing here is real.\n')

  if (size === 'lived') {
    const at = (i) => `Years/${2016 + (i % 10)}/${WORDS[Math.floor(i / 10) % 20]}/Entry ${String(i).padStart(4, '0')}.md`
    for (let i = 0; i < 5000; i++) {
      const paragraphs = Array.from({ length: 3 + Math.floor(rnd() ** 3 * 40) }, () => sentence(rnd, 45))
      const links = Array.from({ length: Math.floor(rnd() * 4) }, () => `[[Entry ${String(Math.floor(rnd() * 5000)).padStart(4, '0')}]]`)
      put(at(i), frontmatter({ title: `Entry ${i}`, tags: `[${WORDS[i % 7]}, ${WORDS[i % 31]}]`, created: date() }) + `# Entry ${i}\n\n${paragraphs.join('\n\n')}\n\n${links.join(' ')}\n`)
    }
    put('Long note.md', frontmatter({ title: 'Long note', created: date() }) + '# Long note\n\n' + Array.from({ length: 400 }, (_, i) => `## Part ${i}\n\n${sentence(rnd, 60)}\n\n- ${sentence(rnd, 8)}\n- **${sentence(rnd, 5)}**`).join('\n\n') + '\n')
  }

  if (size === 'big') {
    for (const count of [500, 2000, 5000]) {
      for (let i = 0; i < count; i++) {
        put(`Big folders/List of ${count}/Note ${String(i).padStart(4, '0')}.md`, frontmatter({ title: `Note ${i}`, created: date() }) + `# Note ${i}\n\n${sentence(rnd, 30)}\n`)
      }
    }
  }
  return files
}
