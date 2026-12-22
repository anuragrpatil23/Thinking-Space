import { describe, expect, it } from 'vitest'
import { createSyncSiteGateBlock, syncSiteNameBlock } from '@/services/lego_blocks/units/syncSiteGateBlock'

const tick = () => new Promise(r => setTimeout(r, 0))

function rig(most = 3) {
  const rests: Array<{ ms: number; over: () => void }> = []
  const gate = createSyncSiteGateBlock({ most, sleep: ms => new Promise<void>((over) => { rests.push({ ms, over }) }) })
  const got: string[] = []
  const ask = (name: string, site: string, options?: Parameters<typeof gate.enter>[1]) => void gate.enter(site, options).then(ok => got.push(ok ? name : `${name}:no`))
  return { gate, rests, got, ask }
}

describe('turns at a site, for the whole app', () => {
  it('knows a site by one name, however it is written', () => {
    expect(['https://www.Example.com/a?b', 'example.com', ' EXAMPLE.com:443 '].map(syncSiteNameBlock)).toEqual(['example.com', 'example.com', 'example.com'])
    expect(syncSiteNameBlock('library')).toBe('library')
  })

  it('gives one turn at a time to a site, and lets other sites go beside it', async () => {
    const { gate, got, ask } = rig()
    ask('a1', 'a.com'); ask('a2', 'https://a.com/x'); ask('b', 'b.com')
    await tick()
    expect(got).toEqual(['a1', 'b'])
    gate.leave('a.com')
    await tick()
    expect(got).toEqual(['a1', 'b', 'a2'])
  })

  it('lets a site rest after its answer, without the rest taking a place from others', async () => {
    const { gate, rests, got, ask } = rig(1)
    ask('a1', 'a.com'); ask('a2', 'a.com'); ask('b', 'b.com')
    await tick()
    gate.leave('a.com', 500)
    await tick()
    expect(got).toEqual(['a1', 'b'])
    gate.leave('b.com')
    rests[0].over()
    await tick()
    expect(rests[0].ms).toBe(500)
    expect(got).toEqual(['a1', 'b', 'a2'])
  })

  it('puts a person first, even one who asks while already in line', async () => {
    const { gate, got, ask } = rig()
    let asked = false
    ask('on', 'a.com'); ask('background', 'a.com'); ask('later', 'a.com', { urgent: () => asked })
    await tick()
    asked = true
    gate.leave('a.com')
    await tick()
    expect(got).toEqual(['on', 'later'])
  })

  it('leaves the line when stopped, and holds nothing', async () => {
    const { gate, got, ask } = rig()
    const stop = new AbortController()
    ask('on', 'a.com'); ask('stopped', 'a.com', { signal: stop.signal }); ask('next', 'a.com')
    await tick()
    stop.abort()
    gate.leave('a.com')
    await tick()
    expect(got).toEqual(['on', 'stopped:no', 'next'])
  })

  it('counts "too many requests" across everyone who asks', () => {
    const { gate } = rig()
    gate.limited('https://a.com')
    expect(gate.limited('a.com')).toBe(2)
    gate.answered('a.com')
    expect(gate.limited('a.com')).toBe(1)
  })
})
