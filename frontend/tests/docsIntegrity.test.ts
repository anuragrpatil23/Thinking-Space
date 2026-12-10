import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

// The instructions an agent reads are only useful while they are true. These
// checks fail when they drift, so drift is caught by the test run and not by
// the next agent getting lost:
//
//   - every link in the docs leads to a file that exists
//   - every repo path the core docs name in code type exists
//   - every doc can be found from docs/README.md, the one full index
//   - every contract is in CLAUDE.md's contracts table
//   - CLAUDE.md stays inside its size budget
//
// When one fails, fix the doc (or the index), not the test.

const ROOT = resolve(__dirname, '../..')
const read = (path: string) => readFileSync(join(ROOT, path), 'utf-8')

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
  'docs/PLAYBOOKS.md',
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
        // A person's own tabs exist only on their computer.
        if (path.startsWith('frontend/src/personal_extension/my-tabs')) continue
        if (!existsSync(join(ROOT, path))) missing.push(`${file} → ${path}`)
      }
    }
    expect(missing).toEqual([])
  })

  it('lists every doc in docs/README.md', () => {
    const index = read('docs/README.md')
    const unlisted = DOCS
      .filter(path => path !== 'docs/README.md')
      .map(path => relative('docs', path))
      // Listed by its own link, or by a link to a folder it is in (a folder of samples is one entry).
      .filter(path => !index.includes(`(${path})`) && !path.split('/').slice(0, -1).some((_, depth, parts) => index.includes(`(${parts.slice(0, depth + 1).join('/')}/)`)))
    expect(unlisted).toEqual([])
  })

  it('lists every contract in the CLAUDE.md contracts table', () => {
    const claude = read('CLAUDE.md')
    const contracts = DOCS.filter(path => path.startsWith('docs/contracts/'))
    expect(contracts.length).toBeGreaterThan(5)
    expect(contracts.filter(path => !claude.includes(`(${path})`))).toEqual([])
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
