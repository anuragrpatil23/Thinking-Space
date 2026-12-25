import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { slashPathBlock } from './helpers/slashPathBlock'

// The instructions an agent reads are only useful while they are true. These
// checks fail when they drift, so drift is caught by the test run and not by
// the next agent getting lost:
//
//   - every link in the docs leads to a file that exists
//   - every repo path the core docs name in code type exists
//   - every doc can be found from docs/README.md, and every workflow, blocks and history file
//     from its own folder's index
//   - no workflow, blocks or kit page grows into a monolith an agent has to load whole
//   - no contract grows past what can be read before a job, and one that puts its rules first keeps them short
//   - the tabs-repository template's own links hold
//   - every contract is in CLAUDE.md's contracts table, and every security area in SECURITY.md's
//   - CLAUDE.md stays inside its size budget
//
// When one fails, fix the doc (or the index), not the test.

const ROOT = resolve(__dirname, '../..')
/** With the line endings of a Mac, also in a Windows checkout. */
const read = (path: string) => readFileSync(join(ROOT, path), 'utf-8').replace(/\r\n/g, '\n')

function markdownFiles(dir: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(join(ROOT, dir))) {
    const path = `${dir}/${name}`
    if (statSync(join(ROOT, path)).isDirectory()) out.push(...markdownFiles(path))
    else if (name.endsWith('.md')) out.push(path)
  }
  return out
}

const DOCS = markdownFiles('docs')
const SKILLS = existsSync(join(ROOT, '.claude/skills')) ? markdownFiles('.claude/skills') : []
const ROOT_DOCS = ['CLAUDE.md', 'AGENTS.md', 'README.md', 'DEVELOPMENT.md', 'agents/README.md', 'frontend/src/personal_extension/README.md']
const ALL = [...ROOT_DOCS, ...DOCS, ...SKILLS]

// The docs an agent is sent to first. Their file paths must be exact; older design records
// (ADRs, epics) describe the past and are held only to the link check.
const CORE = [
  'CLAUDE.md',
  'docs/README.md',
  'docs/CODEBASE-GUIDE.md',
  ...DOCS.filter(path => path.startsWith('docs/workflows/')),
  'frontend/src/personal_extension/README.md',
  ...DOCS.filter(path => path.startsWith('docs/personal-tabs/')),
  ...SKILLS,
]

const withoutCodeFences = (text: string) => text.replace(/^```[\s\S]*?^```/gm, '')

describe('docs integrity', () => {
  it('has no link to a file that does not exist', () => {
    const broken: string[] = []
    for (const file of ALL) {
      for (const match of withoutCodeFences(read(file)).matchAll(/\]\(([^)\s]+)\)/g)) {
        const target = match[1].split('#')[0]
        if (!target || /^[a-z]+:/i.test(target)) continue
        if (!existsSync(resolve(ROOT, dirname(file), target))) broken.push(`${file} → ${match[1]}`)
      }
    }
    expect(broken).toEqual([])
  })

  it('names no repo path that does not exist, in the docs an agent reads first', () => {
    const missing: string[] = []
    for (const file of CORE) {
      for (const match of withoutCodeFences(read(file)).matchAll(/`((?:frontend|docs|scripts|agents|backend|\.claude)\/[^`\s]+)`/g)) {
        const path = match[1].replace(/[.,:;]+$/, '')
        // A pattern or a placeholder is not a path: `…/*Block.ts`, `<id>`, `{units,integrations}`, a line number.
        if (/[*<>{}…]|:\d/.test(path)) continue
        // A person's own tabs, and the owner's private folder, exist only on their computers.
        if (/^frontend\/src\/personal_extension\/(my-tabs|thinkingspace-personal)/.test(path)) continue
        // Caches the checks write: a fresh copy has none yet.
        if (path.startsWith('frontend/.cache')) continue
        if (!existsSync(join(ROOT, path))) missing.push(`${file} → ${path}`)
      }
    }
    expect(missing).toEqual([])
  })

  it('lists every doc in docs/README.md', () => {
    const index = read('docs/README.md')
    const unlisted = DOCS
      .filter(path => path !== 'docs/README.md')
      .map(path => slashPathBlock('docs', path))
      // Listed by its own link, or by a link to a folder it is in (a folder of samples is one entry).
      .filter(path => !index.includes(`(${path})`) && !path.split('/').slice(0, -1).some((_, depth, parts) => index.includes(`(${parts.slice(0, depth + 1).join('/')}/)`)))
    expect(unlisted).toEqual([])
  })

  // Each of these folders is one kind of knowledge, one topic per file, with an index that says
  // when to open what. A file the index does not name is a file no agent will find.
  const INDEXED_FOLDERS = ['docs/workflows', 'docs/reference/blocks', 'docs/history']

  it('lists every workflow, blocks and history file in its folder index', () => {
    const unlisted: string[] = []
    for (const folder of INDEXED_FOLDERS) {
      const index = read(`${folder}/README.md`)
      for (const name of readdirSync(join(ROOT, folder))) {
        if (name === 'README.md' || !name.endsWith('.md')) continue
        if (!index.includes(`(${name})`)) unlisted.push(`${folder}/${name}`)
      }
    }
    expect(unlisted).toEqual([])
  })

  it('keeps every workflow, blocks and personal-tabs page small enough to load on its own', () => {
    // An agent opens one of these for one job. Past this size, split it by area or by job.
    const tooBig = DOCS
      .filter(path => path.startsWith('docs/workflows/') || path.startsWith('docs/reference/blocks/') || path.startsWith('docs/personal-tabs/'))
      .filter(path => read(path).length > 16_000)
    expect(tooBig).toEqual([])
    // The one page a newcomer reads for a first tab, in place of sixteen: what does not fit belongs on another
    expect(read('docs/personal-tabs/FIRST-TAB.md').length).toBeLessThanOrEqual(8_000)
  })

  // A contract is read before every job in its area. Its rules come first, one line each; the why goes under
  // the heading below, or into docs/history/ or docs/reference/blocks/.
  const WHY_HEADING = '\n## Why, and the details\n'

  it('keeps every contract short enough to read before a job, its rules first', () => {
    const tooBig: string[] = []
    for (const path of DOCS.filter(path => path.startsWith('docs/contracts/'))) {
      const text = read(path)
      const limit = 16_000
      if (text.length > limit) tooBig.push(`${path} has ${text.length} characters and may have ${limit}`)
      const rules = text.split(WHY_HEADING)
      if (rules.length > 1 && rules[0].length > 6_000) tooBig.push(`${path} has ${rules[0].length} characters of rules and may have 6000`)
    }
    expect(tooBig).toEqual([])
  })

  it('starts every workflow by saying when to use it', () => {
    const missing = DOCS
      .filter(path => path.startsWith('docs/workflows/') && !path.endsWith('README.md'))
      .filter(path => !/^\*\*Use when:\*\* /m.test(read(path)))
    expect(missing).toEqual([])
  })

  it('ships a tabs-repository template whose own links hold', () => {
    const template = 'frontend/scripts/personal-tabs-repo-template'
    const broken: string[] = []
    for (const file of markdownFiles(template)) {
      for (const match of read(file).matchAll(/\]\(([^)\s]+)\)/g)) {
        const target = match[1].split('#')[0]
        if (!target || /^[a-z]+:/i.test(target)) continue
        if (!existsSync(resolve(ROOT, dirname(file), target))) broken.push(`${file} → ${match[1]}`)
      }
    }
    expect(broken).toEqual([])
    for (const name of ['CLAUDE.md', 'AGENTS.md', 'README.md', 'docs/workflows/README.md', 'docs/reference/README.md', 'docs/history/README.md']) {
      expect(existsSync(join(ROOT, template, name)), name).toBe(true)
    }
  })

  it('lists every contract in the CLAUDE.md contracts table', () => {
    const claude = read('CLAUDE.md')
    const contracts = DOCS.filter(path => path.startsWith('docs/contracts/'))
    expect(contracts.length).toBeGreaterThan(5)
    // The security contract has a file for each area, and its own table that leads to them
    const areas = contracts.filter(path => path.startsWith('docs/contracts/security/'))
    const security = read('docs/contracts/SECURITY.md')
    expect(areas.length).toBeGreaterThan(5)
    expect(areas.filter(path => !security.includes(`(${slashPathBlock('docs/contracts', path)})`))).toEqual([])
    expect(contracts.filter(path => !areas.includes(path) && !claude.includes(`(${path})`))).toEqual([])
  })

  it('keeps CLAUDE.md inside its budget', () => {
    // It is loaded into every session. New detail goes in a contract or a reference doc.
    expect(read('CLAUDE.md').length).toBeLessThan(40_000)
  })

  it('gives every skill a name and a description that says when to use it', () => {
    for (const file of SKILLS.filter(path => path.endsWith('SKILL.md'))) {
      const text = read(file)
      expect(text, file).toMatch(/^---\nname: [a-z0-9-]+\ndescription: .{40,}\n---\n/)
    }
  })
})
