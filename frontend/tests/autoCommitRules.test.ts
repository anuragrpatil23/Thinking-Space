import { describe, expect, it } from 'vitest'
import { addGitignoreLineBlock, autoCommitTimesBlock, heldLineBlock, isKeptOutBlock, parseGitChangesBlock, pushProblemBlock, whyHeldBlock } from '@/services/lego_blocks/units/autoCommitRulesBlock'

describe('the rules of a snapshot', () => {
  it('reads what git says changed', () => {
    expect(parseGitChangesBlock(' M a b.md\n?? "with space \\"x\\".md"\n?? new/\n D gone.md\nR  old.md -> "new name.md"\nUU both.md\nA  added.md\n').map(({ path, ...is }) => `${path}: ${Object.entries(is).filter(([, on]) => on).map(([key]) => key).join(' ')}`)).toEqual([
      'a b.md: ', 'with space "x".md: isNew', 'new: isFolder isNew', 'gone.md: isGone', 'new name.md: ', 'both.md: isClash', 'added.md: isNew isAdded',
    ])
  })

  it('knows the times on both sides of midnight', () => {
    const at = (day: number, hour: number) => new Date(2026, 11, day, hour).getTime()
    expect(autoCommitTimesBlock(at(25, 8))).toEqual({ last: at(24, 23), next: at(25, 12) })
    expect(autoCommitTimesBlock(at(25, 12))).toEqual({ last: at(25, 12), next: at(25, 23) })
    expect(autoCommitTimesBlock(at(31, 23) + 1)).toEqual({ last: at(31, 23), next: at(32, 12) })
  })

  it('tells a key from a presentation and a sample', () => {
    expect(['.env', 'a/prod.env', 'x/ID_RSA', 'k.p12', 'client_secret_1.json'].map(name => whyHeldBlock(name, 10))).toEqual(Array(5).fill('secret'))
    expect([whyHeldBlock('talk.key', 900_000), whyHeldBlock('server.key', 1700)]).toEqual([null, 'secret'])
    expect(['.env.example', 'environment.md', 'secrets.md', 'keys.md'].map(name => whyHeldBlock(name, 10))).toEqual([null, null, null, null])
  })

  it('believes only a plain line of .gitignore', () => {
    expect(isKeptOutBlock('.env\n', 'new/.env')).toBe(true)
    expect(isKeptOutBlock('*.pem\n', 'new/a.pem')).toBe(true)
    expect(isKeptOutBlock('secrets/\n', 'new/secrets/a.pem')).toBe(true)
    expect(isKeptOutBlock('secrets/\n', 'new/secrets')).toBe(false)
    expect(isKeptOutBlock('*.pem\n!public.pem\n', 'new/public.pem')).toBe(false)
    expect(isKeptOutBlock('/ai/*\n!/ai/keep/\n.env\n', 'new/.env')).toBe(true)
    expect(isKeptOutBlock('# .env\n', 'new/.env')).toBe(false)
  })

  it('adds a line once, with the line ends that are there', () => {
    expect(addGitignoreLineBlock('a\r\n', 'b*.env')).toBe('a\r\n/b\\*.env\r\n')
    expect(addGitignoreLineBlock('/b.env\n', 'b.env')).toBe('/b.env\n')
    expect(() => addGitignoreLineBlock('', 'a\n*')).toThrow()
  })

  it('says it in few words', () => {
    expect(heldLineBlock([{ path: 'a/film.mov', why: 'large', bytes: 120 * 1024 * 1024 }, { path: 'x', why: 'secret', bytes: 1 }])).toBe('Nothing pushed: film.mov is 120 MB, and 1 more file')
    expect(pushProblemBlock("fatal: unable to access 'x': Could not resolve host: github.com")).toMatch('no connection')
    expect(pushProblemBlock("fatal: unable to access 'x': The requested URL returned error: 403")).toMatch('sign-in')
    expect(pushProblemBlock('remote: something odd\nmore')).toBe('Not pushed: something odd')
  })
})
