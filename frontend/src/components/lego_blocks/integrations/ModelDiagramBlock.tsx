// A model drawn in 3D: the step strip, the stage and the cards under it. A thin
// React shell around the framework-free mount, which is loaded on demand so
// three.js never reaches the app's startup bundle. The parent gives it a box of
// full content width; it sets its own height.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { SheetCloseButtonBlock, SheetFrameBlock } from '@/components/lego_blocks/units/SheetFrameBlock'
import type { ModelSpec, ModelValues } from '../../../services/lego_blocks/units/modelDiagramFormatBlock'
import type { MethodSpec, MethodValues } from '../../../services/lego_blocks/units/methodDiagramFormatBlock'
import type { ModelDiagramHandleBlock, ModelDiagramSelectionBlock } from '../../../services/lego_blocks/integrations/modelDiagramMountBlock'
import type { ModelDiagramTrainingPropsBlock } from '../../../services/lego_blocks/units/modelDiagramTrainingRowBlock'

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
  /** What the drawing shows now (step, input, row, picks), told whenever it changes: for a panel beside it. */
  onSelection?: (selection: ModelDiagramSelectionBlock) => void
  /** A choice made outside the drawing (another input, row or pick). Each new object is applied once. */
  choice?: { input?: string; t?: number; sel?: Record<string, number | null> } | null
  /**
   * Details the page has to show (an input in full, say), in the app's own side sheet over the page:
   * opened by a view button named `label` and by a pick in the drawing (only picks under `keys`, when given).
   * `kind` is the small line over the sheet's `title`.
   */
  detail?: { label: string; keys?: string[]; kind: string; title: string; content: ReactNode }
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
  const [detailOpen, setDetailOpen] = useState(false)
  const closeDetail = useCallback(() => setDetailOpen(false), [])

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
          run: p.training.run, world: p.training.world, curve: p.training.curve, landscape: p.training.landscape, method: p.training.method, valuesIndex: p.training.valuesIndex,
          loadValues: p.training.loadValues ? (step, question) => latest.current.training!.loadValues!(step, question) : undefined,
          index: p.training.index, position: p.training.position,
          loadSnapshot: (index) => latest.current.training!.loadSnapshot(index),
          loadTable: p.training.loadTable ? (index) => latest.current.training!.loadTable!(index) : undefined,
          onPlace: (index, position) => latest.current.training?.onPlace?.(index, position),
        } : undefined,
        loadValues: (input) => latest.current.loadValues(input),
        loadPicture: (input) => latest.current.loadPicture?.(input) ?? Promise.resolve(null),
        onStep: (step, part) => latest.current.onStep(step, part),
        onPickBlock: (id) => latest.current.onPickBlock?.(id),
        onSelection: (selection) => latest.current.onSelection?.(selection),
        detail: p.detail ? { label: p.detail.label, keys: p.detail.keys } : undefined,
        onDetail: () => setDetailOpen(true),
        onOpenModel: p.onOpenModel ? (model) => latest.current.onOpenModel?.(model) : undefined,
        onReady: (info) => latest.current.onReady?.(info),
      })
    })
    return () => { gone = true; setDetailOpen(false); handleRef.current?.dispose(); handleRef.current = null }
    // A different model, set of inputs or training run is a different drawing.
  }, [props.spec, props.inputs, props.training?.run])

  useEffect(() => { handleRef.current?.setStep(props.step, props.part) }, [props.step, props.part])
  useEffect(() => { handleRef.current?.setTheme(props.theme) }, [props.theme])
  useEffect(() => { if (props.choice) handleRef.current?.select(props.choice) }, [props.choice])
  useEffect(() => { if (props.training) handleRef.current?.setTraining(props.training.index, props.training.position) }, [props.training?.index, props.training?.position])

  return (
    <>
      <div ref={hostRef} className={props.className} />
      {detailOpen && props.detail ? (
        <SheetFrameBlock sheetKey="model-diagram-detail" defaultWidth={760} minWidth={440} onClose={closeDetail} ariaLabel={props.detail.title}>
          <header className="shrink-0 border-b border-border/40 px-8 pb-5 pt-3 sm:px-14">
            <div className="-mx-1.5 flex min-h-8 items-center justify-end"><SheetCloseButtonBlock onClose={closeDetail} className="shrink-0 hover:bg-muted" /></div>
            <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-label leading-4 text-muted-foreground">
              <span aria-hidden className="h-2.5 w-2.5 rounded-[3px] bg-primary/70 ring-1 ring-foreground/15" />
              <span>{props.detail.kind}</span>
            </div>
            <h2 className="mt-1 max-w-[60ch] whitespace-pre-wrap break-words text-2xl font-semibold leading-tight tracking-tight">{props.detail.title}</h2>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <div className="mx-auto max-w-[1200px] px-8 pb-16 pt-8 sm:px-14">{props.detail.content}</div>
          </div>
        </SheetFrameBlock>
      ) : null}
    </>
  )
}
