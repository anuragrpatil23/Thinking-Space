import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// One way to write a thing, everywhere (docs/contracts/UI-STYLES.md, "Words, dates and times").
// Read from the source, so a new screen is covered without being listed here.
const SRC = join(__dirname, '../src')
const read = (dir: string): { file: string; line: number; text: string }[] => readdirSync(join(SRC, dir), { recursive: true })
  .map(String).filter(name => /\.tsx?$/.test(name))
  .flatMap(name => readFileSync(join(SRC, dir, name), 'utf8').split('\n').map((text, at) => ({ file: `${dir}/${name}`, line: at + 1, text })))
  .filter(({ text }) => !/^\s*(\/\/|\*|\/\*|\{\/\*)/.test(text))
const LINES = ['components', 'pages'].flatMap(read)
const found = (rule: RegExp) => LINES.filter(({ text }) => rule.test(text)).map(({ file, line, text }) => `${file}:${line} ${text.trim().slice(0, 100)}`)

describe('words, dates and times are written one way', () => {
  it('ends an unfinished word with "…", not three dots', () => {
    expect(found(/[A-Za-z]{2}\.\.\.(['"`<]|\s*$)/).filter(line => !line.includes('AbCdEf'))).toEqual([])
  })

  it('writes a command in sentence case', () => {
    expect(found(/\b(label|title|aria-label|ariaLabel)(: |=)['"](New|Open|Copy|Delete|Add|Rename|Show|Hide|Move|Close|Remove) ([a-z]+ )*(Folder|File|Path|Link|Drawing|Note|Tab|Window|Notebook|Table|Session|Default|Absolute|Relative)\b/)).toEqual([])
  })

  it('writes a day as the region in Settings has it, with no "22nd"', () => {
    expect(found(/toLocaleDateString\((undefined|\[\]|'[a-z]{2}-[A-Z]{2}'|\))/)).toEqual([])
    expect(found(/\['th', 'st', 'nd', 'rd'\]/)).toEqual([])
  })

  it('writes a clock time as the region has it', () => {
    expect(found(/toLocaleTimeString\((undefined|\[\]|'[a-z]{2}-[A-Z]{2}'|\))|toLocaleString\((undefined|\[\]|'[a-z]{2}-[A-Z]{2}'), \{.*hour:/)).toEqual([])
    expect(found(/\? '?(am|a)'? : '?(pm|p)'?\b|clockTimeBlock\(/).filter(line => !line.includes('aiActivityChainTextBlock'))).toEqual([])
  })

  it('writes how long something took with formatTabDurationBlock', () => {
    expect(found(/\$\{[^}]*\} ?h \$\{[^}]*\} ?m(in)?`/)).toEqual([])
  })

  it('says "messages", not "msgs"', () => {
    expect(found(/>[Mm]sgs?<|'Msgs?'|\} msgs?\b|, msgs?,/)).toEqual([])
  })
})
