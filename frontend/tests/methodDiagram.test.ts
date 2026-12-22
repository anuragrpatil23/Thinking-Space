import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { methodTrainingStepsBlock, methodUpdateBeforeBlock, parseMethodSpecBlock, parseMethodValuesBlock, type MethodSpec, type MethodValues } from '../src/services/lego_blocks/units/methodDiagramFormatBlock'
import { layoutMethodDiagramBlock, methodDiagramStopsBlock, methodStartWordBlock } from '../src/services/lego_blocks/units/methodDiagramLayoutBlock'
import { methodEquationBlock, methodLongSumBlock } from '../src/services/lego_blocks/units/methodDiagramEquationBlock'
import { methodChanceBlock, methodChanceInSumBlock, methodFieldBlock, methodLogFloorBlock, methodNumberBlock, methodPairBlock, methodRatioTopBlock, methodSpreadBlock, methodStepDigitsBlock } from '../src/services/lego_blocks/units/methodDiagramPartsBlock'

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

// Scenes as they were before the part kinds moved onto the registry: one hash for the whole view and
// for each stop, with and without numbers. METHOD_SCENES_WRITE=1 takes them again, on purpose only.
const BEFORE = fileURLToPath(new URL('./fixtures/method-diagrams/scenes.before.json', import.meta.url))
function sceneHashes(m: MethodSpec, v: MethodValues | null): Record<string, string> {
  const out: Record<string, string> = {}
  const t0 = v ? methodStartWordBlock(m, v) : 0
  for (const focus of [null, ...methodDiagramStopsBlock(m).map((s) => s.id)]) for (const t of [...new Set([0, 1, t0])]) {
    const scene = layoutMethodDiagramBlock(m, v, { ...start, focus, t, open: focus })
    out[`${focus ?? 'whole'}@${t}`] = createHash('sha256').update(JSON.stringify(scene)).digest('hex').slice(0, 16)
  }
  return out
}
function expectSameAsBefore(key: string, m: MethodSpec, v: MethodValues | null) {
  const now = sceneHashes(m, v)
  const all: Record<string, Record<string, string>> = existsSync(BEFORE) ? JSON.parse(readFileSync(BEFORE, 'utf8')) : {}
  if (process.env.METHOD_SCENES_WRITE === '1') { all[key] = now; writeFileSync(BEFORE, `${JSON.stringify(all, null, 1)}\n`); return }
  expect(now).toEqual(all[key])
}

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
    expect(scene.stops.slice(-1)[0]!.id).toBe('m_after')
    expectSameAsBefore('teacher-marks, read again', parsed.value, p.value)
    expect(scene.stops).toHaveLength(12)
    // the view frames the marks and the average beside them, not the second field of words
    const f = scene.stops.slice(-1)[0]!.frame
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

// Two attempts of different lengths, right and wrong, read before a first step and before a second one.
function limitedValues() {
  const written = [[0.5, 0.4], [0.2, 0.5, 0.8]], now2 = [[0.75, 0.44], [0.1, 0.55, 0.4]]
  const guess = [[0.5, 0.75], [0.5, 0.25, -0.25]], score = [1, 0]
  const advantage = guess.map((r, k) => r.map((g) => score[k] - g))
  // 1.5 and 1.1 in the right attempt; 0.5, 1.1 and 0.5 in the wrong one, whose last word has a number above 0
  const ratio2 = now2.map((r, k) => r.map((p, j) => p / written[k][j]))
  const limited1 = advantage, limited2 = [[0.6, 0.275], [-0.4, -0.275, 0.125]]
  const mean = (rows: number[][]) => rows.flat().reduce((s, x) => s + x, 0) / 5
  return {
    ...head,
    attempts: [
      { id: 'a', words: ['Q', 'x', 'y'], first_marked: 1, ended: 'stopped' },
      { id: 'b', words: ['Q', 'x', 'y', 'z'], first_marked: 1, ended: 'stopped' },
    ],
    parts: {
      verdict: { attempts: score, inputs: { right: score } }, written: { words: written }, guess: { words: guess }, advantage: { words: advantage },
      now_1: { words: written }, ratio_1: { words: written.map((r) => r.map(() => 1)) }, limited_1: { words: limited1 }, one_1: { value: mean(limited1) },
      update_1: { weight: 'w', shape: [4, 4], rate: 0.01, before: [[1, 2]], slope: [[10, -10]], after: [[1.1, 1.9]] },
      now_2: { words: now2 }, ratio_2: { words: ratio2 }, limited_2: { words: limited2 }, one_2: { value: mean(limited2) },
      update_2: { weight: 'w', shape: [4, 4], rate: 0.01, before: [[1.1, 1.9]], slope: [[-10, 10]], after: [[1, 2]] },
    },
  }
}

describe('a limited ratio, over more than one step', () => {
  const card = (focus: string, t: number) => JSON.stringify(layoutMethodDiagramBlock(spec('limited-ratio'), good('limited-ratio', limitedValues()), { ...start, focus, t }).what)
  it('adds up: the score less the guess, the ratio, the limit on each side, and one average over all the words', () => {
    expect(problems('limited-ratio', limitedValues())).toEqual([])
    const wrong = (path: string, change: (v: ReturnType<typeof limitedValues>) => void) => { const v = limitedValues(); change(v); expect(problems('limited-ratio', v).join()).toContain(path) }
    wrong('parts.advantage', (v) => { v.parts.advantage.words[0][0] = -0.5 })
    wrong('parts.ratio_2', (v) => { v.parts.ratio_2.words[0][0] = 1.2 })
    // held by the limit, above it and below it, and past it without being held
    wrong('parts.limited_2', (v) => { v.parts.limited_2.words[0][0] = 0.75 })
    wrong('parts.limited_2', (v) => { v.parts.limited_2.words[1][0] = -0.25 })
    wrong('parts.limited_2', (v) => { v.parts.limited_2.words[1][2] = 0.2 })
    // averaging each attempt first would give another number
    wrong('parts.one_2', (v) => { v.parts.one_2.value = ((0.6 + 0.275) / 2 + (-0.4 - 0.275 + 0.125) / 3) / 2 })
  })
  it('makes each step start from the weights the last one left', () => {
    const v = limitedValues()
    v.parts.update_2.before = [[1, 1.9]]; v.parts.update_2.after = [[0.9, 2]]
    expect(problems('limited-ratio', v).join()).toContain('update_1 left 1.1')
    const w = limitedValues(); w.parts.update_2.weight = 'another'
    expect(problems('limited-ratio', w).join()).toContain('another weight')
  })
  it('leaves an update alone that no changed weights reach, such as one of another model', () => {
    const parts = spec('limited-ratio').parts
    expect(methodUpdateBeforeBlock(parts.find((p) => p.id === 'update_2')!, parts)?.id).toBe('update_1')
    expect(methodUpdateBeforeBlock(parts.find((p) => p.id === 'update_1')!, parts)).toBeNull()
  })
  it('draws a ratio from 1, and a ratio of 1 as no bar even when every one in its part is 1', () => {
    const m = spec('limited-ratio'), v = good('limited-ratio', limitedValues())
    expect(methodRatioTopBlock({ values: v, parts: new Map(m.parts.map((p) => [p.id, p])) })).toBeCloseTo(0.5)
    const scene = layoutMethodDiagramBlock(m, v, { ...start, focus: 'ratio_1', t: 1 })
    expect(scene.labels.some((l) => l.parts.some(([, t]) => t.includes('a bar starts at 1')))).toBe(true)
    expect(scene.legend.some(([k]) => k.startsWith('Ratios'))).toBe(true)
  })
  it('counts the words past the limit, and the ones it holds, on the card', () => {
    expect(card('limited_2', 1)).toContain('3 of the 5 words have a ratio past the limit, below 0.8 or above 1.2')
    expect(card('limited_2', 1)).toContain('for 2 of those')
    expect(card('limited_1', 1)).toContain('0 of the 5 words')
    expect(card('guess', 1)).toContain('from −0.25 to 0.75, over all 5 words')
    expect(card('guess', 1)).not.toContain('half of it comes from')
  })
  it('writes each sum out with its own numbers, and says when the limit counts', () => {
    const m = spec('limited-ratio'), v = good('limited-ratio', limitedValues()), parts = new Map(m.parts.map((p) => [p.id, p]))
    const eq = (id: string, attempt: number, word: number) => methodEquationBlock(parts.get(id)!, { values: v, parts, at: { attempt, word }, cell: 0 }).join('\n')
    expect(eq('advantage', 0, 2)).toContain('m = 1.00 − 0.750 = 0.25')
    expect(eq('ratio_2', 0, 1)).toContain('r = 0.750 ÷ 0.500 = 1.500')
    expect(eq('limited_2', 0, 1)).toContain('c = 1.2')
    expect(eq('limited_2', 0, 1)).toContain('the second is smaller, so the limit counts: m = 0.60')
    expect(eq('limited_2', 1, 1)).toContain('the second is smaller, so the limit counts: m = −0.40')
    expect(eq('limited_2', 1, 3)).toContain('the first is smaller, so the limit does not count: m = 0.13')
    expect(eq('limited_2', 1, 2)).toContain('r is inside the limit')
    expect(eq('one_2', 0, 1)).toContain('5 words, in every attempt together')
    expect(eq('guess', 0, 1)).toBe('')
  })
  it('starts on the word the limit changes most, so the limit can be seen at work', () => {
    const m = spec('limited-ratio'), v = good('limited-ratio', limitedValues())
    // 1.5 x 0.5 is limited to 0.6, which takes off 0.15; 0.5 x -0.5 is limited to -0.4, which also takes off 0.15; the first one wins
    expect(methodStartWordBlock(m, v)).toBe(1)
  })
  it('counts its training steps from its updates', () => {
    expect(methodTrainingStepsBlock(spec('limited-ratio'))).toBe('2 training steps')
    expect(methodTrainingStepsBlock(spec('checker'))).toBe('one training step')
  })
  it('gives a long method wider rows, so the whole of it is not a tall thin strip', () => {
    const m = spec('limited-ratio'), v = limitedValues()
    // many attempts: more lines of words than two have, in every part
    const many = <T>(xs: T[]): T[] => new Array(12).fill(0).flatMap(() => xs)
    const parts = Object.fromEntries(Object.entries(v.parts as Record<string, { words?: unknown[]; attempts?: number[] }>).map(([id, p]) => [id, { ...p, ...(p.words ? { words: many(p.words) } : {}), ...(p.attempts ? { attempts: many(p.attempts) } : {}) }]))
    const long = { ...v, attempts: many(v.attempts).map((a) => ({ ...a, words: new Array(160).fill('w') })), parts } as unknown as MethodValues
    const tall = layoutMethodDiagramBlock(m, long, start).all, short = layoutMethodDiagramBlock(m, good('limited-ratio', v), start).all
    expect(tall.hw).toBeGreaterThan(short.hw)
    expect(tall.hh * 2).toBeLessThan(500)
  })
  it('refuses a limit where there is none, a limited mark without one, and a ratio of anything but picks', () => {
    const bad = (from: string, to: string) => { const p = parseMethodSpecBlock(source('limited-ratio').replace(from, to)); return p.ok ? '' : JSON.stringify(p.problems) }
    expect(bad('rule: limited, limit: 0.2, in: [ratio_1', 'rule: limited, in: [ratio_1')).toContain('has a limit')
    expect(bad('rule: minus,', 'rule: minus, limit: 0.2,')).toContain('has a limit')
    expect(bad('in: [ratio_1, advantage]', 'in: [advantage, ratio_1]')).toContain('reads a ratio mark first')
    expect(bad('in: [now_1, written]', 'in: [guess, written]')).toContain('reads two picks')
    expect(bad('in: [verdict, guess]', 'in: [guess, verdict]')).toContain('in that order')
    expect(bad('over: all_words', 'over: everything')).toContain('all_words')
  })
})

describe('a sum written out', () => {
  // a typeset minus sign and a bracketed number, read back as a number
  const num = (s: string) => Number(s.replace(/[()]/g, '').replace('−', '-').replace(/ x 10([⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+)/, (_, e: string) => `e${[...e].map((c) => (c === '⁻' ? '-' : '⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(c))).join('')}`))
  const sumOf = (name: string, values: MethodValues, id: string, at = { attempt: 0, word: 1 }, cell = 0) => {
    const sp = spec(name)
    return methodEquationBlock(sp.parts.find((p) => p.id === id)!, { values, parts: new Map(sp.parts.map((p) => [p.id, p])), at, cell })
  }
  it('starts in symbols, puts the numbers in, and comes to the result on the page', () => {
    const values = good('checker-score', scoreValues())
    const log = sumOf('checker-score', values, 'log')
    expect(log[0]).toContain('m = ln(p)')
    expect(log.slice(-1)[0]).toBe('m = ln(0.500) = −0.69')
    const scaled = sumOf('checker-score', values, 'scaled', { attempt: 2, word: 1 })
    const [, a, b, r] = /^m = (\S+) × (\S+) = (\S+)$/.exec(scaled.slice(-1)[0]!)!
    expect(methodNumberBlock(num(a) * num(b))).toBe(r)
    const stands = sumOf('checker-score', values, 'standing').slice(-1)[0]!
    const [, x, avg, sd, z] = /^s = \((\S+) − (\S+)\) ÷ (\S+) = (\S+)$/.exec(stands)!
    expect(methodNumberBlock((num(x) - num(avg)) / num(sd))).toBe(z)
    expect(sumOf('checker-score', values, 'share', { attempt: 2, word: 1 }).slice(-1)[0]).toMatch(/÷ 4 = /)
    expect(sumOf('checker-score', values, 'update')[0]).toContain('new w = w + 0.01 × g')
    expect(sumOf('checker-score', values, 'update').slice(-2)[0]).toMatch(/= 1\.1000000$/)
  })
  it('has nothing to write out for a word of the question, or a part that works nothing out', () => {
    const values = good('checker-score', scoreValues())
    expect(sumOf('checker-score', values, 'log', { attempt: 0, word: 0 })).toEqual([])
    expect(sumOf('checker-score', values, 'pick')).toEqual([])
  })
  it('keeps a long sum adding up as written: its first terms, the rest, the total, and the average', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const xs = Array.from({ length: 137 }, (_, i) => Math.abs(Math.sin((i + 1) * seed * 12.9898)) ** 3 * 12)
      const mean = xs.reduce((s, x) => s + x, 0) / xs.length
      const said = methodLongSumBlock(xs, 8, xs.length, mean), d = said.first.split('.')[1].length
      expect(said.terms.reduce((s, t) => s + num(t), 0).toFixed(d)).toBe(said.first)
      expect((num(said.first) + num(said.rest)).toFixed(d)).toBe(said.total)
      expect(methodNumberBlock(num(said.total) / xs.length)).toBe(methodNumberBlock(mean))
    }
  })
  it('stands in the corner of the step it is for, and on no other', () => {
    const scene = layoutMethodDiagramBlock(spec('checker-score'), good('checker-score', scoreValues()), { ...start, t: 1, focus: 'scaled' })
    expect(scene.labels.filter((l) => l.mode === 'dock').map((l) => l.tag)).toEqual(['step:scaled'])
    const whole = layoutMethodDiagramBlock(spec('checker-score'), good('checker-score', scoreValues()), start)
    expect(whole.labels.some((l) => l.mode === 'dock')).toBe(false)
  })
})

describe('who wrote the text, the loop, and a check', () => {
  const looped = (more = '') => source('checker-score')
    .replace('name: RL with a checker, as a score', 'name: RL with a checker, as a score\nknown_as: its usual name\nloop: {from: student_after, to: question, label: The next step, note: The later steps were not run.}')
    .replace('parts:\n  - {id: text, kind: text, by: student}', `parts:\n  - {id: question, kind: question}\n  - {id: writer, kind: model, closed: true, role: student, model: Test, in: [question]${more || ', note: Copied from a saved run.'}}\n  - {id: text, kind: text, by: student, in: [writer]}`)
    .replace('steps:\n', 'steps:\n  - {id: writer, text: a, with: [question]}\n')
    .replace('- {id: typical_after, text: a, with: [student_after, pick_after, log_after]}', '- {id: student_after, text: a}\n  - {id: typical_after, text: a, check: true, with: [pick_after, log_after]}')
  const parsed = (s: string) => { const p = parseMethodSpecBlock(s); if (!p.ok) throw new Error(JSON.stringify(p.problems)); return p.value }
  const refused = (s: string) => { const p = parseMethodSpecBlock(s); return p.ok ? '' : p.problems.map((x) => `${x.at}: ${x.message}`).join() }
  it('draws the line back with words and no numbers, and outlines the check', () => {
    const sp = parsed(looped())
    expect(sp.known_as).toBe('its usual name')
    const v = parseMethodValuesBlock(JSON.stringify(scoreValues()), 'run', sp)
    if (!v.ok) throw new Error(JSON.stringify(v.problems))
    const scene = layoutMethodDiagramBlock(sp, v.value, start)
    const labels = scene.labels.filter((l) => l.tag === '*').map((l) => l.parts.map((x) => x[1]).join(' '))
    const line = labels.find((l) => l.includes('The next step'))!
    expect(line).toContain('were not run')
    expect(line).not.toMatch(/\d/)
    expect(labels).toContain('a check, not part of the loop')
    expect(labels).toContain('Test the student, closed')
    // the whole loop is inside the view
    const lefts = scene.rods.flatMap((r) => [r.a[0], r.b[0]])
    expect(Math.min(...lefts)).toBeGreaterThan(scene.all.cx - scene.all.hw)
  })
  it('joins parts in different rows without a line going down through the shapes between them', () => {
    const sp = parsed(looped())
    const v = parseMethodValuesBlock(JSON.stringify(scoreValues()), 'run', sp)
    if (!v.ok) throw new Error(JSON.stringify(v.problems))
    const scene = layoutMethodDiagramBlock(sp, v.value, start)
    expectSameAsBefore('checker-score, looped', sp, v.value)
    const down = scene.rods.filter((r) => r.r === 0.1 && r.a[0] === r.b[0] && r.a[1] !== r.b[1])
    expect(down.length).toBeGreaterThan(0)
    for (const r of down) for (const b of scene.slabs) {
      const beside = Math.abs(r.a[0] - b.c[0]) >= b.w / 2
      const apart = Math.max(r.a[1], r.b[1]) <= b.c[1] - b.h / 2 || Math.min(r.a[1], r.b[1]) >= b.c[1] + b.h / 2
      expect(beside || apart).toBe(true)
    }
  })
  it('refuses a closed model that does not say where its text came from, and a loop from a check', () => {
    expect(refused(looped(' '))).toContain('parts.writer: is closed')
    expect(refused(looped().replace('- {id: student_after, text: a}\n  ', '').replace('with: [pick_after, log_after]', 'with: [student_after, pick_after, log_after]'))).toContain('starts inside a check')
    expect(refused(looped().replace('to: question', 'to: text'))).toContain('back to the first part')
    expect(refused(looped().replace('from: student_after', 'from: student,'.replace(',', '')))).toContain('has to start from a model')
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

describe('the scenes are what they were before the part kinds moved onto the registry', () => {
  it.each([['checker', checkerValues], ['teacher-marks', teacherValues], ['checker-score', scoreValues], ['teacher-fixed', fixedValues]] as const)('%s, with its numbers and without', (name, make) => {
    expectSameAsBefore(name, spec(name), good(name, make()))
    expectSameAsBefore(`${name}, no numbers`, spec(name), null)
  })
})
