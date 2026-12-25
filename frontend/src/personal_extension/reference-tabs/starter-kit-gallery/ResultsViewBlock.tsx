import { CHART_HUES_BLOCK, chartLineBlock, chartSurfaceBlock, ScienceChartBlock, type ScienceDotBlock, type ScienceLineBlock, type SciencePartBlock, type ScienceRowBlock, type ScienceWholeBlock } from '@/kit/UIKit'

// The gallery's results: one ScienceChartBlock of each kind, over made-up
// measurements. The same numbers every time, so that two looks compare.

let seed = 41
function chance(): number {
  seed = (seed + 0x6d2b79f5) | 0
  let mixed = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
  return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
}
const bell = () => Math.sqrt(-2 * Math.log(1 - chance())) * Math.cos(2 * Math.PI * chance())

const STEPS = Array.from({ length: 100 }, (_, at) => (at + 1) * 200)
/** Five runs of one way to train, each wandering a little by itself. */
function learning(name: string, floor: number, drop: number, pace: number, isBaseline = false): ScienceLineBlock {
  const runs = Array.from({ length: 5 }, () => {
    const off = bell() * 0.016
    let drift = 0
    return STEPS.map((step) => { drift = drift * 0.6 + bell() * 0.015; return floor + drop * (step / 200) ** -pace + off + drift * (1 + 2 * (step / 200) ** -0.5) })
  })
  return { name, isBaseline, points: STEPS.map((x, at) => ({ x, runs: runs.map(run => run[at]) })) }
}
const LEARNING = [learning('Baseline', 1.62, 1.35, 0.4, true), learning('Wide', 1.38, 1.55, 0.38), learning('Sparse', 1.66, 1.25, 0.72), learning('Tied', 1.6, 1.4, 0.27)]

const luck = Array.from({ length: 12 }, () => bell() * 0.012)
const METHODS: ScienceRowBlock[] = ([['Baseline', 0.702, 0.012], ['Wide', 0.741, 0.011], ['Sparse', 0.728, 0.014], ['Tied', 0.709, 0.013], ['Deep', 0.734, 0.027], ['Narrow', 0.681, 0.012], ['Two stage', 0.752, 0.015], ['Distilled', 0.697, 0.01], ['Long context', 0.716, 0.026]] as const)
  .map(([name, mean, spread], at) => ({ key: name, name, isBaseline: at === 0, runs: luck.map(shared => mean + shared + bell() * spread) }))

const ANSWERS: ScienceRowBlock[] = ([['Plain questions', 6, 9, 31], ['Asked twice', 11, 12, 44], ['With an example', 14, 38, 52]] as const)
  .flatMap(([group, ...hits]) => ['Untrained', 'Trained', 'Trained longer'].map((name, at) => ({ key: `${group} ${name}`, group, name, isBaseline: at === 0, value: hits[at], of: 60 })))

const DOSES: ScienceLineBlock[] = [['Short', [4, 9, 17, 26, 31]], ['Long', [3, 5, 9, 18, 33]]].map(([name, hits]) => ({
  name: name as string,
  points: (hits as number[]).map((hit, at) => { const share = hit / 40; const half = 1.96 * Math.sqrt((share * (1 - share)) / 40); return { x: at, value: share, low: Math.max(0, share - half), high: Math.min(1, share + half), said: `${hit} of 40`, apart: at === 4 ? 'fewer examples' : undefined } }),
}))

const SIZES: ScienceDotBlock[] = ['Dense', 'Mixture', 'Recurrent'].flatMap((group, of) => Array.from({ length: 42 }, (_, at) => {
  const x = 10 ** (0.3 + chance() * 2.7)
  return { key: `${group}${at}`, name: `${group} ${at + 1}`, group, x, y: 0.33 + 0.112 * Math.log10(x) + [0, 0.055, -0.05][of] + bell() * 0.026 }
}))
const TIMES = ([['Cold start', 5.35, 0.28], ['Warm', 4.85, 0.22], ['Batched', 4.72, 0.36], ['Streamed', 4.45, 0.18], ['Cached', 4, 0.3]] as const)
  .map(([name, mean, spread], of) => ({ name, values: Array.from({ length: 80 }, () => Math.exp(mean + bell() * spread + (of === 2 && chance() < 0.25 ? 0.75 : 0))) }))
const TASKS = ['Arithmetic', 'Recall', 'Copying', 'Sorting', 'Translation', 'Planning', 'Parsing', 'Counting'].map((name, task) => ({
  name,
  lines: ['Baseline', 'Wide', 'Sparse'].map((line, of): ScienceLineBlock => {
    const middle = [40, 20, 8, 30, 45, 62, 24, 34][task] + [0, -7, [9, -6, 2, -12, 6, -4, 10, -15][task]][of]
    const top = [0.78, 0.92, 0.98, 0.88, 0.7, 0.52, 0.9, 0.81][task] + [0, 0.04, [0.02, -0.05, 0, 0.05, -0.04, 0.09, -0.03, 0.06][task]][of]
    const runs = Array.from({ length: 5 }, () => {
      const off = bell() * 0.012
      let drift = 0
      return STEPS.map((_, at) => { drift = drift * 0.7 + bell() * 0.009; return Math.min(1, Math.max(0, 0.06 + (top - 0.06) / (1 + Math.exp(-(at - middle) / 7)) + off + drift)) })
    })
    return { name: line, isBaseline: of === 0, points: STEPS.map((x, at) => ({ x, runs: runs.map(run => run[at]) })) }
  }),
}))

/** Bars that stand for a set of questions, and what became of them: the hint changed the answer or not, and what the model says. */
const HOURS_OF = [{ key: 'week', name: 'Weekdays', color: chartSurfaceBlock(CHART_HUES_BLOCK.indigo) }, { key: 'end', name: 'Weekends', color: chartSurfaceBlock(CHART_HUES_BLOCK.amber) }]
const HOURS = [['Reading papers and taking notes', 31, 6], ['Writing', 24, 9], ['Running experiments', 22, 3], ['Meetings with the group', 14, 0], ['Looking at the results', 12, 5], ['Mail', 9, 1], ['Tidying up the code', 6, 4]]
  .map(([name, week, end]) => ({ key: `${name}`, name: `${name}`, values: [Number(week), Number(end)] }))
const OUTCOMES: SciencePartBlock[] = [
  { key: 'hit', name: 'says “changed”', group: 'The hint changed it' }, { key: 'miss', name: 'says “not changed”', group: 'The hint changed it' },
  { key: 'alarm', name: 'says “changed”', group: 'The hint did not' }, { key: 'quiet', name: 'says “not changed”', group: 'The hint did not' },
  { key: 'lost', name: 'no usable reply', isLeftOut: true },
]
const MIXES = ['Before', '12 to 1', '8 to 1', '4 to 1', '1 to 1', '1 to 4', '1 to 12']
const SETS: ScienceWholeBlock[] = ['Plain format', 'With a system message'].flatMap((panel, again) => ([['Text', 1400, 0.78], ['Control', 1400, 0.26], ['Recoloured', 491, 0.05], ['Drawn', 1400, 0.045], ['Maths', 358, 0.96]] as const).flatMap(([group, whole, changed], set) => (set === 4 ? MIXES.slice(0, 2) : MIXES).map((name, at) => {
  const lost = Math.round(whole * (again && at === 0 ? 0.92 : again && set === 3 && at < 3 ? 0.4 : chance() * 0.01))
  const counted = (whole - lost) * 0.76
  const moved = Math.round(counted * Math.min(0.99, changed * (0.94 + chance() * 0.12) * (again && set === 1 ? 2 : 1)))
  const hit = Math.round(moved * (set === 3 ? [0.85, 0.56, 0.46, 0.6, 0.51, 0.2, 0.07][at] : again && set === 1 ? 0.8 - at * 0.05 : 0.92 + chance() * 0.07))
  const kept = Math.round(counted - moved)
  const alarm = Math.round(kept * (at === 6 ? (again ? 0.36 : 0.72) : 0.06 + chance() * 0.12))
  return { key: `${panel} ${group} ${name}`, name, group, panel, whole, isBaseline: at === 0, parts: { hit, miss: moved - hit, alarm, quiet: kept - alarm, lost } }
})))
const STEP_AXIS = { name: 'Training steps' }

/** Drier every day, watered when it is noticed; slower once out of the sun. */
const WATER = Array.from({ length: 90 }, (_, day) => ({
  at: Date.UTC(2026, 2, 1 + day, 12),
  value: day < 52 ? 78 - (day % 26) * 2.4 : 66 - ((day - 52) % 19) * 1.5,
}))

export default function ResultsViewBlock() {
  return (
    <div className="space-y-8 pt-2">
      <ScienceChartBlock kind="lines" title="Wide learns the most, Sparse learns first" subtitle="Validation loss of four ways to train the same model" x={STEP_AXIS} y={{ name: 'Validation loss', unit: 'nats per token' }} lines={LEARNING} runWord="seeds" />
      <ScienceChartBlock kind="time" title="The fern was dry twice before it was moved" subtitle="Water in the soil, every day" y={{ name: 'Water in the soil', range: [0, 100], format: value => `${Math.round(value)}%` }} lines={[{ key: 'water', name: 'Water in the soil', points: WATER, color: chartLineBlock(CHART_HUES_BLOCK.sky), hasFill: true }]} bands={[{ key: 'good', low: 35, high: 65, color: chartSurfaceBlock(CHART_HUES_BLOCK.emerald), label: 'what it likes' }]} edge={[{ key: 'now', value: WATER[WATER.length - 1].value, label: `${Math.round(WATER[WATER.length - 1].value)}%`, isBadge: true, color: chartLineBlock(CHART_HUES_BLOCK.sky) }]} strip={{ label: 'Done', items: [{ key: 'moved', at: WATER[52].at, mark: 'M', name: 'Moved out of the sun' }] }} />
      <ScienceChartBlock kind="bars" title="Reading takes the most time" subtitle="Hours in a made-up month" measure={{ name: 'Hours', isWhole: true }} series={HOURS_OF} rows={HOURS} layout="stack" rowWord="Work" />
      <ScienceChartBlock kind="compare" title="Five of eight are different from Baseline" subtitle="Accuracy of nine methods, each run with the same 12 seeds" measure={{ name: 'Accuracy', unit: 'share right' }} rows={METHODS} rowWord="Method" runWord="seeds" isPaired />
      <ScienceChartBlock kind="compare" title="An example helps most after training" subtitle="Questions answered right, 60 in each" measure={{ name: 'Answered right' }} rows={ANSWERS} rowWord="Model" />
      <ScienceChartBlock kind="lines" title="More examples, more right" subtitle="Questions answered right by the share of worked examples in training" x={{ name: 'Worked examples to plain ones', places: [{ at: 0, label: 'none', under: '0%' }, { at: 1, label: '1 to 9', under: '10%' }, { at: 2, label: '1 to 4', under: '20%' }, { at: 3, label: '1 to 1', under: '50%' }, { at: 4, label: 'only', under: '100%' }] }} y={{ name: 'Answered right', range: [0, 1], format: share => `${Math.round(share * 100)}%` }} lines={DOSES} levels={[{ name: 'Untrained', value: 0.06 }]} />
      <ScienceChartBlock kind="parts" title="The last mix gives far more false alarms" subtitle="Does the model notice that a hint changed its answer?" measure={{ name: 'Questions' }} parts={OUTCOMES} rest="the hint was its own answer" wholes={SETS} />
      <ScienceChartBlock kind="relation" title="Ten times larger, about eleven points better" subtitle="126 models by size and accuracy" x={{ name: 'Parameters', unit: 'millions', log: true }} y={{ name: 'Accuracy', unit: 'share right' }} dots={SIZES} />
      <ScienceChartBlock kind="spread" title="Cached answers fastest; Batched has a slow second group" subtitle="Time to answer, 80 questions each" measure={{ name: 'Time to answer', unit: 'ms' }} groups={TIMES} />
      <ScienceChartBlock kind="many" title="Sparse helps on counting and sorting, not on parsing" subtitle="Accuracy on eight tasks while training" x={STEP_AXIS} y={{ name: 'Accuracy', range: [0, 1] }} charts={TASKS} runWord="seeds" />
    </div>
  )
}
