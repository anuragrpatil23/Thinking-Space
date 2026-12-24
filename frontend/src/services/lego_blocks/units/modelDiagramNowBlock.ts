// What a model diagram shows now: the step in focus, the input and its numbers, the row and the picks, and the scene laid out from them.
// Nothing here touches the page: the mount changes this, then draws it.
import { isMethodSpecBlock, methodTrainingStepsBlock, type MethodSpec, type MethodValues } from './methodDiagramFormatBlock'
import { layoutMethodDiagramBlock, methodDiagramStopsBlock, methodStartWordBlock } from './methodDiagramLayoutBlock'
import type { ModelSpec, ModelValues } from './modelDiagramFormatBlock'
import { layoutModelDiagramBlock, modelDiagramStopsBlock } from './modelDiagramLayoutBlock'
import type { ModelDiagramPassStateBlock, ModelDiagramSceneBlock, ModelDiagramStateBlock } from './modelDiagramSceneBlock'
import type { createModelDiagramTrainingRowBlock, ModelDiagramTrainingPropsBlock } from './modelDiagramTrainingRowBlock'
import { layoutTrainingDiagramBlock, trainingDiagramStopsBlock } from './trainingDiagramLayoutBlock'

export type ModelDiagramNowStateBlock = ModelDiagramStateBlock & Required<Omit<ModelDiagramPassStateBlock, 'stage' | 'feedback'>> & Pick<ModelDiagramPassStateBlock, 'stage'>
export type ModelDiagramSubjectBlock = ReturnType<typeof modelDiagramSubjectBlock>
type TrainingSource = ReturnType<ReturnType<typeof createModelDiagramTrainingRowBlock>['source']> | undefined

/** What is drawn: a model, a training step round a model, or a method; its stops and its words. */
export function modelDiagramSubjectBlock(props: { spec: ModelSpec | MethodSpec; training?: ModelDiagramTrainingPropsBlock }) {
  const { spec } = props
  const method = isMethodSpecBlock(spec) ? spec : null
  const training = !method ? props.training ?? null : null
  const stops = method ? methodDiagramStopsBlock(method) : training ? trainingDiagramStopsBlock(spec as ModelSpec, training.method) : modelDiagramStopsBlock(spec as ModelSpec)
  const wholeName = method ? 'The whole method' : training ? 'The whole training step' : 'The whole model'
  const homeName = method ? 'Whole method' : training ? 'Whole picture' : 'Whole model'
  const hintText = training ? 'One training step, as a loop. Press Play to watch the run. Click any part to fly to it; click the glass box to open the model. Drag to turn.' : method ? `This is one drawing of ${methodTrainingStepsBlock(method)}. ` + 'Click a step name or a part to fly to it. A word stands in the same place in every part, so click one to follow it from part to part. Drag to turn, right-drag to slide.' : 'This is one drawing of the whole model. Click a step name or any block to fly into that part. Once inside, click any block to see the step that made it, at work on that number. Drag to turn, right-drag to slide. Block height: for similarity scores and for shares, taller means a larger value. For every other bar it is the size of the number, with negative numbers drawn paler.'
  return { spec, method, training, stops, wholeName, homeName, hintText }
}

/** The scene for the present state, laid out once and kept. */
function createScenes({ spec, method }: ModelDiagramSubjectBlock, size: () => { w: number; h: number }) {
  const scenes = new Map<string, ModelDiagramSceneBlock>()
  const now = (state: ModelDiagramNowStateBlock, input: string | null, v: ModelValues | MethodValues | null, run: TrainingSource) => {
    // the stage's size, to the nearest 5 px, so a step's numbers are spaced for the room there is
    const { w, h } = size(), sw = Math.round(w / 5) * 5, sh = Math.round(h / 5) * 5
    state.stage = sw > 0 && sh > 0 && state.focus ? { w: sw, h: sh } : undefined
    const key = JSON.stringify([v ? input : null, state.focus, state.t, state.sel, state.pass, state.showNew, state.head, state.example, state.open, state.stage, run?.key ?? null])
    let s = scenes.get(key)
    if (!s) {
      s = method ? layoutMethodDiagramBlock(method, v as MethodValues | null, state)
        : run ? layoutTrainingDiagramBlock(spec as ModelSpec, run.src, state)
          : layoutModelDiagramBlock(spec as ModelSpec, v as ModelValues | null, state)
      if (scenes.size >= 6) scenes.delete(scenes.keys().next().value as string)
      scenes.set(key, s)
    }
    return s
  }

  return { now, clear: () => scenes.clear() }
}

/** What is shown now, and the ways it changes. Each change is only a change: the caller draws. */
export function createModelDiagramNowBlock(subject: ModelDiagramSubjectBlock, { inputs, given, step, part, size }: {
  inputs: string[]
  given: Record<string, ModelValues | MethodValues> | undefined
  step: number
  part: string | undefined
  /** The stage's size in pixels. */
  size: () => { w: number; h: number }
}) {
  const { method, training, stops } = subject
  const values = new Map<string, ModelValues | MethodValues>(Object.entries(given ?? {}))
  const scenes = createScenes(subject, size)
  let input: string | null = inputs[0] ?? null
  const state: ModelDiagramNowStateBlock = { focus: null, t: training ? 99 : 5, sel: {}, pass: 0, showNew: true, head: 0, example: 0, open: null, stage: undefined }
  const stopFor = (step: number, part?: string) => {
    if (!step) return null
    const mine = stops.filter((s) => s.specStep === step)
    return (part ? mine.find((s) => s.part === part || s.id === part) : undefined)?.id ?? mine[0]?.id ?? null
  }
  state.focus = stopFor(step, part)
  const modelValues = () => (input && !method ? values.get(input) as ModelValues | undefined : undefined)

  return {
    state,
    stopFor,
    input: () => input,
    /** The numbers of the input shown, when it is a model's and they are here. */
    modelValues,
    has: (name: string) => values.has(name),
    scene: (run: TrainingSource) => scenes.now(state, input, input ? values.get(input) ?? null : null, run),
    /** An input's numbers have come. True when they are the ones shown. */
    take(name: string, v: ModelValues | MethodValues) {
      values.set(name, v)
      if (name !== input) return false
      if (method) state.t = methodStartWordBlock(method, v as MethodValues)
      else state.t = Math.min(state.t, Math.max(0, ((v as ModelValues).prompt_tokens ?? (v as ModelValues).tokens.length) - 1))
      return true
    },
    setInput(name: string) {
      input = name; state.sel = {}; state.pass = 0
      const v = method ? values.get(name) as MethodValues | undefined : undefined
      if (method && v) state.t = methodStartWordBlock(method, v)
    },
    /** How many words the model has written: the last one is the row at work. */
    setPass(n: number) {
      state.pass = Math.max(0, n); state.sel = {}
      const v = modelValues()
      const rows = v ? Math.min(v.tokens.length, (v.prompt_tokens ?? v.tokens.length) + state.pass) : 1
      state.t = state.pass === 0 ? Math.min(5, rows - 1) : rows - 1
    },
    choose({ t, sel }: { t?: number; sel?: Record<string, number | null> }) {
      if (t !== undefined) state.t = t
      if (sel) for (const [key, value] of Object.entries(sel)) { if (value === null) delete state.sel[key]; else state.sel[key] = value }
    },
    clear() { scenes.clear(); values.clear() },
  }
}
