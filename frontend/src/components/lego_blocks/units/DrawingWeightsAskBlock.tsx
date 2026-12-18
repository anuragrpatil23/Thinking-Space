// The app's own question, above a drawing and outside it: may this drawing have
// a model's weights from a linked code folder? The page cannot show, style or
// answer it; its words come from the app (the file and folder names) and the
// model's name is shown as text.

import { Button } from '@/components/lego_blocks/units/ui/button'
import type { DrawingWeightsAskItemBlock } from '@/components/lego_blocks/hooks/integrations/useDrawingWeightsBlock'

export default function DrawingWeightsAskBlock({ asks, onAnswer }: { asks: DrawingWeightsAskItemBlock[]; onAnswer: (ask: DrawingWeightsAskItemBlock, yes: boolean) => void }) {
  if (!asks.length) return null
  return (
    <div className="flex flex-col gap-2 border-b border-border bg-card px-4 py-2 text-sm text-foreground" role="region" aria-label="This drawing asks for a model">
      {asks.map((a) => (
        <div key={a.name} className="flex flex-wrap items-center gap-3">
          <span className="min-w-0 flex-1">
            This drawing asks for the model <b>{a.name}</b>: the file <b>{a.file}</b> in your linked folder <b>{a.folder}</b>. It can then answer with no server running. It gets the model's numbers only, nothing else from the folder.
          </span>
          <Button size="sm" onClick={() => onAnswer(a, true)}>Allow</Button>
          <Button size="sm" variant="ghost" onClick={() => onAnswer(a, false)}>Not now</Button>
        </div>
      ))}
    </div>
  )
}
