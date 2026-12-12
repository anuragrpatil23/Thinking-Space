// The layout of a training run's picture. There is no drawing here: a run's picture is its method file
// (`<run>.method.yaml`, in the run's picture folder) laid out by the method layout, with the run itself as
// the source of every number (trainingMethodSourceBlock). Which parts a training step has, in what order and
// where they stand is the file's to say, so another way of training is another file and no new code. A run
// without a method file says so in plain words, and draws nothing else. Pure.
// Notes: docs/reference/blocks/training-picture.md, docs/reference/blocks/method-diagrams.md.
import type { ModelSpec } from './modelDiagramFormatBlock'
import type { MethodSpec } from './methodDiagramFormatBlock'
import { modelDiagramStopsBlock, type ModelDiagramPassStateBlock, type ModelDiagramSceneBlock, type ModelDiagramStateBlock } from './modelDiagramLayoutBlock'
import { layoutMethodDiagramBlock, methodDiagramStopsBlock } from './methodDiagramLayoutBlock'
import { trainingMethodSourceBlock, type TrainingDiagramSourceBlock } from './trainingMethodSourceBlock'

export {
  TRAINING_BOWL_REACH_BLOCK, TRAINING_BOWL_SIDE_BLOCK, TRAINING_DIAGRAM_ROWS_BLOCK, decodeFloat16Block, shrinkModelSceneBlock, trainingBowlLossBlock, trainingBowlSharesBlock,
  trainingInsideValuesBlock, trainingModelValuesBlock, trainingPieceNameBlock, trainingRowsBlock, trainingShownPiecesBlock, trainingSmallNumberBlock, trainingTableAddressBlock,
  type TrainingDiagramSourceBlock, type TrainingInputTableBlock, type TrainingInsideBlock, type TrainingInsideValuesBlock,
} from './trainingMethodSourceBlock'

/**
 * The stops of a training picture: the steps of its method, then the steps inside the model. In the address a
 * step inside the model is 100 + its own number. Without a method file there are only the model's.
 */
export function trainingDiagramStopsBlock(spec: ModelSpec, method?: MethodSpec | null): { id: string; opId: string; part: string; specStep: number }[] {
  return [
    ...(method ? methodDiagramStopsBlock(method) : []),
    ...modelDiagramStopsBlock(spec).map((s) => ({ ...s, specStep: 100 + s.specStep })),
  ]
}

/** Lay a training run out at one snapshot. The same source and state always give the same scene. */
export function layoutTrainingDiagramBlock(spec: ModelSpec, src: TrainingDiagramSourceBlock, state: ModelDiagramStateBlock & ModelDiagramPassStateBlock): ModelDiagramSceneBlock {
  if (src.method) return layoutMethodDiagramBlock(src.method, trainingMethodSourceBlock(spec, src, state, src.method), state)
  // no method file: nothing is drawn, and the reason is said where the drawing would be and on the card
  const said = `This run has no method file. Its picture is drawn from ${src.run.run_id}.method.yaml in the run’s picture folder, which says what parts one training step has and where they stand. Until that file is written there is nothing to draw.`
  return {
    stops: [], strip: [], all: { cx: 0, cy: 0, hw: 30, hh: 12 }, grids: [], slabs: [], rods: [], lines: [], sprites: [], dots: [],
    labels: [{ p: [0, 0, 0], cls: 'or', parts: [['nm', 'This run has no method file'], ['', `${src.run.run_id}.method.yaml is missing from the run’s picture folder`]], tag: '*', rank: 200, mode: 'fixed' }],
    what: [{ t: 'h2', text: 'No method file' }, { t: 'p', text: said }], weights: [], at: null, tokens: [], batch: 1, passes: null, legend: [], dense: false, heads: null, examples: null, open: null,
  }
}
