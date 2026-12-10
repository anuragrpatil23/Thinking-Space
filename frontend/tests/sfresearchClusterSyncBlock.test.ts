import { describe, expect, it } from 'vitest'
import { checkRunFolderBlock, laptopArgsBlock, scrubTokenBlock } from '../electron/src/lego_blocks/sfresearchClusterSyncBlock'

// The rules under test (docs/contracts/SECURITY.md, "The research sync"): only labbook's
// laptop.py runs, with one of five commands; folders come from main's own list by id; a
// run folder must look like one; the token never reaches the renderer.

const labbook = { id: 'lb', path: '/clones/labbook', repo: 'labbook' }
const intro = { id: 'in', path: '/clones/introspection', repo: 'introspection' }
const folders = [labbook, intro]

describe('laptopArgsBlock', () => {
  it('runs only the fixed script, isolated, with one of the five commands', () => {
    expect(laptopArgsBlock({ op: 'ssh' }, labbook, folders)).toEqual({ op: 'ssh', args: ['-I', '/clones/labbook/labbook/laptop.py', 'ssh'] })
    expect(laptopArgsBlock({ op: 'rm' }, labbook, folders)).toEqual({ error: 'That sync request is not valid.' })
    expect(laptopArgsBlock(null, labbook, folders)).toEqual({ error: 'That sync request is not valid.' })
  })

  it('gives queue-state every other clone, by main\'s own paths', () => {
    expect(laptopArgsBlock({ op: 'queue-state', folder: 'anything' }, labbook, folders)).toEqual({
      op: 'queue-state', args: ['-I', '/clones/labbook/labbook/laptop.py', 'queue-state', '/clones/labbook', 'introspection=/clones/introspection'],
    })
  })

  it('names a clone only by an id main knows', () => {
    expect(laptopArgsBlock({ op: 'pull', folder: 'in' }, labbook, folders)).toEqual({ op: 'pull', args: ['-I', '/clones/labbook/labbook/laptop.py', 'pull', 'introspection', '/clones/introspection'] })
    expect(laptopArgsBlock({ op: 'pull', folder: '/etc' }, labbook, folders)).toEqual({ error: 'That linked folder is no longer set up.' })
  })

  it('takes a run folder only when it is one, for pictures and big files', () => {
    const run = 'experiments/e1/runs/run-1'
    expect(laptopArgsBlock({ op: 'fetch-big', folder: 'in', runFolder: run }, labbook, folders)).toMatchObject({ args: expect.arrayContaining(['fetch-big', run]) })
    expect(laptopArgsBlock({ op: 'fetch-big', folder: 'in' }, labbook, folders)).toEqual({ error: 'That is not a run folder.' })
    expect(laptopArgsBlock({ op: 'pictures', folder: 'in', runFolder: '--help' }, labbook, folders)).toEqual({ error: 'That is not a run folder.' })
    expect(laptopArgsBlock({ op: 'pictures', folder: 'in' }, labbook, folders)).toMatchObject({ args: ['-I', '/clones/labbook/labbook/laptop.py', 'pictures', 'introspection', '/clones/introspection'] })
  })
})

describe('checkRunFolderBlock', () => {
  it('accepts run and job folders and nothing that climbs out', () => {
    expect(checkRunFolderBlock('experiments/e1/sub/runs/r1/jobs/j1')).toBe('experiments/e1/sub/runs/r1/jobs/j1')
    expect(checkRunFolderBlock('/experiments/e1/runs/r1/')).toBe('experiments/e1/runs/r1')
    expect(checkRunFolderBlock('experiments/../runs/r1')).toBeNull()
    expect(checkRunFolderBlock('experiments/e1/runs/..')).toBeNull()
    expect(checkRunFolderBlock('src/runs/r1')).toBeNull()
    expect(checkRunFolderBlock(42)).toBeNull()
  })
})

describe('scrubTokenBlock', () => {
  it('takes the token out of anything returned', () => {
    expect(scrubTokenBlock('fatal: https://x-access-token:ghp_abcdefgh123@github.com', 'ghp_abcdefgh123')).toBe('fatal: https://x-access-token:[token]@github.com')
    expect(scrubTokenBlock('no token here', null)).toBe('no token here')
  })
})
