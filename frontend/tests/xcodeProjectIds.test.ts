import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

// Two branches once each gave a new file the same object ID; each was fine alone, and
// together Xcode refused to open the project ("a member of more than one group").
// An ID may name one thing only, wherever it is mentioned.
describe('iOS project file', () => {
  it('gives each object ID one name', () => {
    const text = readFileSync(resolve(__dirname, '../ios/App/App.xcodeproj/project.pbxproj'), 'utf8')
    const names = new Map<string, Set<string>>()
    for (const [, id, name] of text.matchAll(/\b([0-9A-F]{24}) \/\* ([^*]+?) \*\//g)) {
      const base = name.replace(/ in (Sources|Resources|Frameworks|Embed Frameworks)$/, '')
      if (!names.has(id)) names.set(id, new Set())
      names.get(id)!.add(base)
    }
    const clashes = [...names].filter(([, set]) => set.size > 1).map(([id, set]) => `${id}: ${[...set].join(', ')}`)
    expect(clashes).toEqual([])
  })
})
