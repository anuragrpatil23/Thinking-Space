// The input a model's drawing is showing, in full: its pieces in order as the
// model reads them, the piece (row) the drawing is working on, and the other
// saved inputs that can be shown instead. It fills the detail card in the
// drawing's inspector; a choice made here moves the drawing.
import type { ReactNode } from 'react'
import type { ModelDiagramSelectionBlock } from '@/services/lego_blocks/integrations/modelDiagramMountBlock'

export interface ModelInputDetailBlockProps {
  /** Names of the model's saved inputs, in order. */
  inputs: string[]
  /** What the drawing shows now; null until it has drawn. */
  selection: ModelDiagramSelectionBlock | null
  onInput: (input: string) => void
  /** Make one piece of the input the row the drawing works on. */
  onRow: (row: number) => void
}

function SectionBlock({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-5">
      <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.02em] text-zinc-500 dark:text-zinc-400">{title}</h3>
      {children}
    </section>
  )
}

export default function ModelInputDetailBlock({ inputs, selection, onInput, onRow }: ModelInputDetailBlockProps) {
  const tokens = selection?.tokens ?? []
  const row = selection ? Math.min(selection.t, tokens.length - 1) : -1
  return (
    <div className="font-sans text-[12.5px] leading-snug text-foreground">
      <p className="pr-16 text-[11px] font-medium uppercase tracking-[0.04em] text-zinc-500 dark:text-zinc-400">The input shown{selection?.input ? ` · ${selection.input}` : ''}</p>
      {tokens.length
        ? <h2 className="mt-1.5 whitespace-pre-wrap break-words text-[15px] font-semibold leading-snug">{tokens.join('')}</h2>
        : <p className="mt-1.5 text-muted-foreground">{selection?.input ? 'Reading this input’s saved numbers.' : 'This model has no saved input.'}</p>}

      {tokens.length > 0 && (
        <SectionBlock title={`Piece by piece · ${tokens.length} pieces`}>
          <p className="mb-2 text-muted-foreground">The model reads the input as these pieces, one row each. The marked piece is the row the drawing follows inside a step. Click another to follow it.</p>
          <div className="flex flex-wrap gap-1">
            {tokens.map((token, i) => (
              <button key={i} type="button" aria-pressed={i === row} onClick={() => onRow(i)} title={`Row ${i + 1} of ${tokens.length}`} className={`whitespace-pre rounded border px-1.5 py-0.5 font-mono text-[11.5px] leading-tight hover:border-primary ${i === row ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-muted/60 text-foreground'}`}>
                {token.trim() === '' ? (token.includes('\n') ? 'new line' : 'space') : token}
              </button>
            ))}
          </div>
        </SectionBlock>
      )}

      {inputs.length > 1 && (
        <SectionBlock title={`The ${inputs.length} saved inputs`}>
          <ul className="flex flex-col gap-0.5">
            {inputs.map((name) => (
              <li key={name}>
                <button type="button" aria-pressed={name === selection?.input} onClick={() => onInput(name)} className={`w-full rounded px-2 py-1 text-left hover:bg-muted ${name === selection?.input ? 'bg-muted font-medium' : ''}`}>
                  <span>{name}</span>
                </button>
              </li>
            ))}
          </ul>
        </SectionBlock>
      )}
    </div>
  )
}
