// A model drawn in 3D: the step strip, the stage and the cards under it. A thin
// React shell around the framework-free mount, which is loaded on demand so
// three.js never reaches the app's startup bundle. The parent gives it a box of
// full content width; it sets its own height.
import { useEffect, useRef } from 'react'
import type { ModelSpec, ModelValues } from '../../../services/lego_blocks/units/modelDiagramFormatBlock'
import type { MethodSpec, MethodValues } from '../../../services/lego_blocks/units/methodDiagramFormatBlock'
import type { ModelDiagramHandleBlock, ModelDiagramTrainingPropsBlock } from '../../../services/lego_blocks/integrations/modelDiagramMountBlock'

export interface ModelDiagramBlockProps {
  /** A model, or a training method. */
  spec: ModelSpec | MethodSpec
  /** Names of the values files, in order. */
  inputs: string[]
  /** Called only when the drawing needs an input's values. */
  loadValues: (input: string) => Promise<ModelValues | MethodValues>
  /** An address an <img> can show for the picture that went in with this input; null when it has none. */
  loadPicture?: (input: string) => Promise<string | null>
  /** A training run to draw on the model: the picture then follows `training.index` and `training.position`. */
  training?: ModelDiagramTrainingPropsBlock
  /** 1-based index into spec.steps; 0 is the whole model. */
  step: number
  /** The stop inside that step, when the step opens into several. */
  part?: string
  onStep: (step: number, part?: string) => void
  onPickBlock?: (id: string) => void
  /** A method's model was opened: its model page, by name. */
  onOpenModel?: (model: string) => void
  theme?: 'light' | 'dark'
  onReady?: (info: { firstFrameMs: number }) => void
  className?: string
}

export default function ModelDiagramBlock(props: ModelDiagramBlockProps) {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const handleRef = useRef<ModelDiagramHandleBlock | null>(null)
  const latest = useRef(props)
  latest.current = props

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    let gone = false
    void import('../../../services/lego_blocks/integrations/modelDiagramMountBlock').then(({ mountModelDiagram }) => {
      if (gone) return
      const p = latest.current
      handleRef.current = mountModelDiagram(host, {
        spec: p.spec, inputs: p.inputs, step: p.step, part: p.part, theme: p.theme, appearance: 'app',
        training: p.training ? {
          run: p.training.run, world: p.training.world, curve: p.training.curve, index: p.training.index, position: p.training.position,
          loadSnapshot: (index) => latest.current.training!.loadSnapshot(index),
          loadTable: p.training.loadTable ? (index) => latest.current.training!.loadTable!(index) : undefined,
          onPlace: (index, position) => latest.current.training?.onPlace?.(index, position),
        } : undefined,
        loadValues: (input) => latest.current.loadValues(input),
        loadPicture: (input) => latest.current.loadPicture?.(input) ?? Promise.resolve(null),
        onStep: (step, part) => latest.current.onStep(step, part),
        onPickBlock: (id) => latest.current.onPickBlock?.(id),
        onOpenModel: p.onOpenModel ? (model) => latest.current.onOpenModel?.(model) : undefined,
        onReady: (info) => latest.current.onReady?.(info),
      })
    })
    return () => { gone = true; handleRef.current?.dispose(); handleRef.current = null }
    // A different model, set of inputs or training run is a different drawing.
  }, [props.spec, props.inputs, props.training?.run])

  useEffect(() => { handleRef.current?.setStep(props.step, props.part) }, [props.step, props.part])
  useEffect(() => { handleRef.current?.setTheme(props.theme) }, [props.theme])
  useEffect(() => { if (props.training) handleRef.current?.setTraining(props.training.index, props.training.position) }, [props.training?.index, props.training?.position])

  return <div ref={hostRef} className={props.className} />
}
