import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { parseMethodSpecBlock, parseMethodValuesBlock, type MethodSpec, type MethodValues } from '../src/services/lego_blocks/units/methodDiagramFormatBlock'
import { layoutMethodDiagramBlock, methodDiagramStopsBlock, methodStartWordBlock } from '../src/services/lego_blocks/units/methodDiagramLayoutBlock'
import { methodChanceBlock, methodChanceInSumBlock, methodFieldBlock, methodLogFloorBlock, methodNumberBlock, methodPairBlock, methodSpreadBlock, methodStepDigitsBlock } from '../src/services/lego_blocks/units/methodDiagramPartsBlock'

const source = (name: string) => readFileSync(fileURLToPath(new URL(`./fixtures/method-diagrams/${name}.method.yaml`, import.meta.url)), 'utf8')
const spec = (name: string): MethodSpec => {
  const p = parseMethodSpecBlock(source(name))
  if (!p.ok) throw new Error(JSON.stringify(p.problems))
  return p.value
}
const head = { run_id: 'made-up', sha256: 'none', ran: { where: 'a test', date: '2026-12-01' }, models: { student: { model: 'Small' } } }
const corner = { weight: 'w', shape: [4, 4], before: [[1, 2]], slope: [[10, -10]], after: [[0.9, 2.1]] }

// Two attempts of different lengths: the first right and stopped, the second wrong and cut off.
function checkerValues() {
  const pick = [[0.5, 0.25], [0.5, 0.5, 0.125]]
  const surprise = pick.map((r) => r.map((p) => -Math.log(p)))
  const verdict = [1 - 0.01 * 10, -0.5]
  const standing = [1, -1]
  const scaled = surprise.map((r, k) => r.map((m) => m * standing[k]))
  const per = scaled.map((r) => r.reduce((s, x) => s + x, 0) / r.length)
  return {
    ...head,
    attempts: [
      { id: 'a', words: ['Q', 'x', 'y'], first_marked: 1, ended: 'stopped' },
      { id: 'b', words: ['Q', 'x', 'y', 'z'], first_marked: 1, ended: 'cut_off' },
    ],
    parts: {
      chances: { words: pick.map((r) => r.map((p) => [['other', p]])) }, pick: { words: pick }, surprise: { words: surprise },
      verdict: { attempts: verdict, inputs: { right: [1, 0], words_after: [10, 0] } }, standing: { attempts: standing },
      scaled: { words: scaled }, per_attempt: { attempts: per }, one: { value: (per[0] + per[1]) / 2 }, update: corner,
    },
  }
}
function teacherValues() {
  const s = [[0.5, 0.8]], t = [[0.25, 0.1]]
  const mark = [[Math.log(2), Math.log(8)]]
  return {
    ...head, models: { student: { model: 'Small' }, teacher: { model: 'Large' } },
    attempts: [{ id: 'a', words: ['Q', 'x', 'y'], first_marked: 1, ended: 'stopped' }],
    parts: {
      s_chances: { words: [[[['x', 0.5]], [['y', 0.8]]]] }, s_pick: { words: s },
      t_chances: { words: [[[['x', 0.25]], [['</think>', 0.7], ['y', 0.1]]]] }, t_pick: { words: t }, t_close: { words: [[0.01, 0.7]] },
      mark: { words: mark }, one: { value: Math.log(16) / 2 }, update: { ...corner, rate: 0.01 },
    },
  }
}
const read = (name: string, v: unknown) => parseMethodValuesBlock(JSON.stringify(v), 'run', spec(name))
const good = (name: string, v: unknown): MethodValues => {
  const p = read(name, v)
  if (!p.ok) throw new Error(JSON.stringify(p.problems))
  return p.value
}
const problems = (name: string, v: unknown) => { const p = read(name, v); return p.ok ? [] : p.problems.map((x) => `${x.at}: ${x.message}`) }
const start = { focus: null, t: 0, sel: {} }

describe('a method is checked before it is drawn', () => {
  it('refuses an unknown kind, a part that reads a later one, and a part with no step', () => {
    const bad = (from: string, to: string) => { const p = parseMethodSpecBlock(source('teacher-marks').replace(from, to)); return p.ok ? '' : JSON.stringify(p.problems) }
    expect(bad('kind: combine', 'kind: magic')).toContain('magic')
    expect(bad('in: [s_chances, text]', 'in: [t_chances, text]')).toContain('not a part listed before it')
    expect(bad('  - {id: mark, text: a}\n', '')).toContain('has no step')
    expect(bad('rule: log_ratio, in: [s_pick, t_pick]', 'rule: log_ratio, in: [s_pick]')).toContain('two picks')
  })
  it('adds every number up again, and names the one that does not', () => {
    expect(problems('checker', checkerValues())).toEqual([])
    expect(problems('teacher-marks', teacherValues())).toEqual([])
    const wrong = (path: string, change: (v: ReturnType<typeof checkerValues>) => void) => { const v = checkerValues(); change(v); expect(problems('checker', v).join()).toContain(path) }
    wrong('parts.surprise', (v) => { v.parts.surprise.words[0][0] += 0.01 })
    wrong('parts.scaled', (v) => { v.parts.scaled.words[1][2] *= -1 })
    wrong('parts.verdict', (v) => { v.parts.verdict.attempts[1] = 0 })
    wrong('words_after', (v) => { delete (v.parts.verdict.inputs as Record<string, unknown>).words_after })
    wrong('parts.standing', (v) => { v.parts.standing.attempts[0] = 0.5 })
    wrong('parts.per_attempt', (v) => { v.parts.per_attempt.attempts[1] = 0 })
    wrong('parts.one', (v) => { v.parts.one.value += 0.1 })
    wrong('parts.pick', (v) => { v.parts.pick.words[1].pop() })
    const t = teacherValues(); t.parts.t_close.words[0][1] = 0.6
    expect(problems('teacher-marks', t).join()).toContain('parts.t_close')
    const u = teacherValues(); u.parts.update.after = [[0.8, 2.1]]
    expect(problems('teacher-marks', u).join()).toContain('parts.update')
  })
  it('says what run the numbers came from, or is refused', () => {
    expect(problems('checker', { ...checkerValues(), run_id: '' }).join()).toContain('run_id')
    expect(problems('checker', { ...checkerValues(), ran: {} }).join()).toContain('ran')
  })
})

describe('the same parts draw all three methods', () => {
  it.each([['checker', checkerValues], ['teacher-marks', teacherValues]] as const)('%s: every part stands clear of the others and has a stop', (name, make) => {
    const m = spec(name), v = good(name, make())
    for (const focus of [null, ...m.parts.map((p) => p.id)]) {
      const scene = layoutMethodDiagramBlock(m, v, { ...start, focus, t: methodStartWordBlock(m, v), open: focus })
      expect(scene.stops.map((s) => s.id)).toEqual(methodDiagramStopsBlock(m).map((s) => s.id))
      for (const s of scene.slabs) expect([...s.c, s.w, s.h, s.d].every(Number.isFinite)).toBe(true)
      expect(scene.what.length).toBeGreaterThan(1)
    }
    const f = layoutMethodDiagramBlock(m, v, start).stops.map((s) => s.frame)
    expect(new Set(f.map((x) => `${x.cx},${x.cy}`)).size).toBe(f.length)
  })
  it('draws the structure before the numbers are in', () => {
    const scene = layoutMethodDiagramBlock(spec('checker'), null, start)
    expect(scene.stops).toHaveLength(11)
    expect(scene.slabs.length).toBeGreaterThan(0)
  })
})

describe('the words', () => {
  const a = (n: number) => ({ id: String(n), words: new Array(n).fill('w'), first_marked: 1, ended: 'stopped' as const })
  it('gives each attempt its own length, with nothing after its last word', () => {
    const f = methodFieldBlock([a(30), a(5)])
    expect(f.per).toBe(1)
    expect(f.cells.filter((c) => c.attempt === 0)).toHaveLength(30)
    expect(f.cells.filter((c) => c.attempt === 1)).toHaveLength(5)
    expect(Math.max(...f.cells.filter((c) => c.attempt === 1).map((c) => c.y))).toBeLessThan(Math.min(...f.cells.filter((c) => c.attempt === 0).map((c) => c.y)))
  })
  it('puts several words in a cell when there are too many, the same number in every attempt, and loses none', () => {
    const f = methodFieldBlock([a(2000), a(700)])
    expect(f.per).toBeGreaterThan(1)
    expect(f.cells.length).toBeLessThanOrEqual(264)
    expect(f.cells.reduce((s, c) => s + c.to - c.from, 0)).toBe(2700)
  })
})

describe('reading again after the update', () => {
  const again = source('teacher-marks')
    .replace('steps:', `  - {id: s_after, kind: model, role: student, model: Small, in: [text, update]}
  - {id: p_after, kind: pick, in: [s_after, text]}
  - {id: m_after, kind: mark, rule: log_ratio, beside: mark, in: [p_after, t_pick]}
  - {id: one_after, kind: combine, over: words, how: mean, beside: one, in: [m_after]}
steps:`) + '  - {id: m_after, text: a, with: [s_after, p_after, one_after]}\n'
  const parsed = parseMethodSpecBlock(again)
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.problems))
  const after = [[0.4, 0.5]], mark = [[Math.log(0.4 / 0.25), Math.log(5)]]
  const base = teacherValues()
  const values = { ...base, parts: { ...base.parts, p_after: { words: after }, m_after: { words: mark }, one_after: { value: (mark[0][0] + mark[0][1]) / 2 } } }

  it('is one stop, framed close enough to read, with two bars in each cell and in the average', () => {
    const p = parseMethodValuesBlock(JSON.stringify(values), 'run', parsed.value)
    if (!p.ok) throw new Error(JSON.stringify(p.problems))
    const scene = layoutMethodDiagramBlock(parsed.value, p.value, { ...start, focus: 'm_after', t: 1 })
    expect(scene.stops.at(-1)!.id).toBe('m_after')
    expect(scene.stops).toHaveLength(12)
    // the view frames the marks and the average beside them, not the second field of words
    const f = scene.stops.at(-1)!.frame
    expect(f.hw * 2).toBeLessThan(methodFieldBlock(values.attempts as never).w * 1.8)
    expect(scene.labels.some((l) => l.parts[0][1] === '0.69 → 0.47')).toBe(true)
    expect(scene.labels.filter((l) => ['before', 'after'].includes(l.parts[0][1])).length).toBe(2)
    expect(JSON.stringify(scene.what)).toContain('2 marks went down, 0 went up')
  })
  it('refuses a part beside one worked out another way, and a part shown by two steps', () => {
    const bad = (text: string) => { const p = parseMethodSpecBlock(text); return p.ok ? '' : JSON.stringify(p.problems) }
    expect(bad(again.replace('beside: mark', 'beside: one'))).toContain('worked out the same way')
    expect(bad(again.replace('with: [s_after', 'with: [mark, s_after'))).toContain('shows already')
  })
})

// The same checker, as a score to raise: three attempts, two of them wrong, one of those cut off and longer.
function scoreValues() {
  const pick = [[0.5, 0.25], [0.5], [0.5, 0.5, 0.125, 0.25]]
  const after = [[0.6, 0.3], [0.4], [0.4, 0.5, 0.1, 0.2]]
  const log = (rows: number[][]) => rows.map((r) => r.map((p) => Math.log(p)))
  const mean = (r: number[]) => r.reduce((s, x) => s + x, 0) / r.length
  const verdict = [1, 0, 0], m = mean(verdict)
  const sd = Math.sqrt(verdict.reduce((s, x) => s + (x - m) ** 2, 0) / 2) + 0.0001
  const standing = verdict.map((x) => (x - m) / sd)
  const scaled = log(pick).map((r, k) => r.map((x) => x * standing[k]))
  const per = scaled.map(mean)
  return {
    ...head,
    attempts: pick.map((r, k) => ({ id: `${k + 1}`, words: ['Q', ...r.map((_, j) => `w${j}`)], first_marked: 1, ended: k === 2 ? 'cut_off' : 'stopped' })),
    parts: {
      verdict: { attempts: verdict, inputs: { right: verdict } }, standing: { attempts: standing }, share: { attempts: standing.map((x, k) => x / pick[k].length) },
      pick: { words: pick }, log: { words: log(pick) }, typical: { attempts: log(pick).map(mean) }, scaled: { words: scaled },
      per_attempt: { attempts: per }, one: { value: mean(per) },
      update: { ...corner, rate: 0.01, after: [[1.1, 1.9]] },
      pick_after: { words: after }, log_after: { words: log(after) }, typical_after: { attempts: log(after).map(mean) },
    },
  }
}

describe('a score to raise', () => {
  it('adds up, with a share for each word and a step up', () => {
    good('checker-score', scoreValues())
    const share = scoreValues(); share.parts.share.attempts[2] *= 2
    expect(problems('checker-score', share).join()).toContain('parts.share')
    const down = scoreValues(); down.parts.update.after = [[0.9, 2.1]]
    expect(problems('checker-score', down).join()).toContain('plus 0.01')
    const log = scoreValues(); log.parts.log.words[0][0] *= -1
    expect(problems('checker-score', log).join()).toContain('parts.log')
  })
  it('writes each attempt\'s division on the card, and the step with its sign', () => {
    const values = good('checker-score', scoreValues())
    const said = (focus: string) => JSON.stringify(layoutMethodDiagramBlock(spec('checker-score'), values, { ...start, focus }))
    expect(said('share')).toContain('÷ 1 words')
    expect(said('share')).toContain('÷ 4 words')
    expect(said('update')).toContain('+ 0.01 x')
    expect(said('update')).not.toContain('− 0.01 x')
  })
  it('names each attempt once, says what it was divided by, and keeps many numbers out of the whole view', () => {
    const values = good('checker-score', scoreValues())
    const texts = (focus: string | null) => layoutMethodDiagramBlock(spec('checker-score'), values, { ...start, focus }).labels.map((l) => ({ t: l.parts.map((x) => x[1]).join(' '), tag: l.tag }))
    expect(texts('share').filter((l) => l.tag === 'step:share').map((l) => l.t)).toEqual(expect.arrayContaining(['attempt 3', '÷ 4 words']))
    expect(texts('typical_after').filter((l) => l.tag === 'step:typical_after').map((l) => l.t)).toEqual(expect.arrayContaining(['attempt 3', 'grey is before, the colour is after']))
    expect(texts(null).filter((l) => l.tag === '*').map((l) => l.t)).not.toContain('−0.14')
  })
  it('refuses a direction anywhere but on a plain update', () => {
    const p = parseMethodSpecBlock(source('checker-score').replace('step: plain, direction: up', 'step: given, direction: up'))
    expect(!p.ok && p.problems.map((x) => x.message).join()).toContain('only a plain update')
  })
})

// One student attempt, read by the teacher: two words, with both models' chance of </think> at each place.
function fixedValues() {
  const s = [[0.5, 0.8]], t = [[0.25, 0.1]], after = [[0.4, 0.7]]
  const ln = (r: number[][]) => r.map((x) => x.map((p) => Math.log(p)))
  const mark = t.map((r, k) => r.map((p, j) => Math.log(p) - Math.log(s[k][j])))
  const push = mark.map((r, k) => r.map((m, j) => m * Math.log(s[k][j])))
  return {
    ...head, models: { student: { model: 'Small' }, teacher: { model: 'Large' } },
    attempts: [{ id: 'a', words: ['Q', 'x', 'y'], first_marked: 1, ended: 'cut_off' }],
    parts: {
      s_chances: { words: [[[['x', 0.5]], [['y', 0.8]]]] }, s_pick: { words: s },
      t_chances: { words: [[[['x', 0.25]], [['y', 0.1]]]] }, t_pick: { words: t },
      mark: { words: mark }, s_close: { words: [[0.001, 0.02]] }, t_close: { words: [[0.000003, 0.00005]] },
      s_log: { words: ln(s) }, push: { words: push }, one: { value: (push[0][0] + push[0][1]) / 2 },
      update: { ...corner, rate: 0.01, after: [[1.1, 1.9]] },
      s_pick_after: { words: after }, mark_after: { words: t.map((r, k) => r.map((p, j) => Math.log(p) - Math.log(after[k][j]))) },
      s_close_after: { words: [[0.002, 0.03]] },
    },
  }
}

describe('a teacher marks the student\'s own words', () => {
  it('adds up, with each fixed mark times ln(chance)', () => {
    good('teacher-fixed', fixedValues())
    const push = fixedValues(); push.parts.push.words[0][1] *= 2
    expect(problems('teacher-fixed', push).join()).toContain('parts.push')
  })
  it('draws tiny chances on one shared log scale, and says what its ends are', () => {
    const values = good('teacher-fixed', fixedValues())
    const sp = spec('teacher-fixed')
    const c = { values, parts: new Map(sp.parts.map((p) => [p.id, p])) }
    // the lowest chance on either strip, 0.000003, starts the scale at 10 to the -6; it is shared by the two
    expect(methodLogFloorBlock(sp.parts.find((p) => p.id === 't_close')!, c)).toBe(-6)
    expect(methodLogFloorBlock(sp.parts.find((p) => p.id === 's_close')!, c)).toBe(-6)
    const labels = layoutMethodDiagramBlock(sp, values, { ...start, t: 1, focus: 't_close' }).labels.filter((l) => l.tag === 'step:t_close').map((l) => l.parts.map((x) => x[1]).join(' '))
    expect(labels.some((l) => l.includes(' vs '))).toBe(true)
    expect(labels.some((l) => l.includes('→'))).toBe(false)
    expect(labels.some((l) => l.includes('log scale: no bar is') && l.includes('grey is the student, the colour is the teacher'))).toBe(true)
  })
  it('says student and teacher, not before and after, when the two are not a before and an after', () => {
    const values = good('teacher-fixed', fixedValues())
    const said = (focus: string) => JSON.stringify(layoutMethodDiagramBlock(spec('teacher-fixed'), values, { ...start, t: 1, focus }).what)
    expect(said('t_close')).toContain('the student: 0.00100;  the teacher: 3.00 x 10⁻⁶')
    expect(said('t_close')).not.toContain('before')
    expect(said('mark_after')).toContain(' before, ')
  })
  it('opens the page of a model that a step shows along with its own part', () => {
    const sp = parseMethodSpecBlock(source('teacher-fixed').replace('model: Large, in', 'model: Large, page: large-model, in'))
    if (!sp.ok) throw new Error('the fixture does not parse')
    const what = layoutMethodDiagramBlock(sp.value, good('teacher-fixed', fixedValues()), { ...start, t: 1, focus: 't_pick' }).what
    expect(what).toContainEqual(expect.objectContaining({ t: 'link', model: 'large-model' }))
  })
  it('refuses a scale where there is none, and names without a pair', () => {
    const bad = (from: string, to: string) => { const p = parseMethodSpecBlock(source('teacher-fixed').replace(from, to)); return p.ok ? '' : p.problems.map((x) => x.message).join() }
    expect(bad('kind: mark, rule: log, in', 'kind: mark, scale: log, rule: log, in')).toContain('only a pick has a scale')
    expect(bad('names: [the student, the teacher]}\n  - {id: mark', 'names: [the student]}\n  - {id: mark')).toContain('names are two words')
    expect(bad('scale: log, in: [teacher, text]', 'in: [teacher, text]')).toContain('stands beside')
  })
})

describe('what is said about the numbers', () => {
  it('gives a chance near 1 enough digits for its logarithm to come out by hand', () => {
    for (const p of [0.993534, 0.999196, 0.6, 0.0402448, 0.00000406562]) {
      const said = methodChanceInSumBlock(p).replace(/ x 10⁻(.)/, (_, d) => `e-${'⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(d)}`)
      expect(methodNumberBlock(-Math.log(Number(said)))).toBe(methodNumberBlock(-Math.log(p)))
    }
  })
  it('never rounds a chance to a 0% or a 100% it is not', () => {
    expect(methodChanceBlock(0.99924)).toBe('99.9%')
    expect(methodChanceBlock(0.999999)).toBe('over 99.9%')
    expect(methodChanceBlock(0.996)).toBe('99.6%')
    expect(methodChanceBlock(0.0000026)).toBe('under 0.001%')
    expect(methodChanceBlock(1)).toBe('100%')
  })
  it('writes small numbers with a real power of ten', () => {
    expect(methodNumberBlock(-0.0000228)).toBe('−2.3 x 10⁻⁵')
    expect(methodNumberBlock(2.3995)).toBe('2.40')
  })
  it('gives a step enough digits to add up by hand to the saved result', () => {
    // page 2's first drawn weight: with three digits of slope and seven decimals, the sum ends one off
    const [b, s, f] = [-0.0005645751953125, 0.0117445, -0.0005528306937776506]
    const d = methodStepDigitsBlock(b, s, f, 0.001)
    expect((Number(b.toFixed(d.weight)) + 0.001 * Number(s.toPrecision(d.slope))).toFixed(d.weight)).toBe(f.toFixed(d.weight))
    expect((Number(b.toFixed(7)) + 0.001 * Number(s.toPrecision(3))).toFixed(7)).not.toBe(f.toFixed(7))
  })
  it('gives two numbers that are compared the same decimals', () => {
    expect(methodPairBlock(-0.00298577, 0.0887204)).toEqual(['−0.0030', '0.0887'])
    expect(methodPairBlock(2.39949, 2.18493)).toEqual(['2.40', '2.18'])
  })
  it('counts how the marks are shared out', () => {
    expect(methodSpreadBlock([10, 1, 1, 0.001])[0]).toBe('half of it comes from 1 of the 4 words')
    expect(methodSpreadBlock([10, 1, 1, 0.001])[1]).toBe('1 word is under a tenth of the average size')
  })
})
