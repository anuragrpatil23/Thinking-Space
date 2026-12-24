import { FileText, History } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import type { ParsedSession } from '@/services/lego_blocks/units/aiActivityParserBlock'
import { formatTabTimeBlock } from '@/services/lego_blocks/units/tabFormatBlock'
import type { ChainSessionStatusBlock } from '@/services/lego_blocks/integrations/getChainTranscriptBlock'

/** When a session ran, from and to. */
export function formatSessionWhenBlock(s: ParsedSession): string {
  const a = formatTabTimeBlock(s.startedIso)
  if (!s.endedIso || s.endedIso === s.startedIso) return a
  return `${a}–${formatTabTimeBlock(s.endedIso)}`
}

/** Status presentation in one place: the list pill, the card, and the empty
 *  state all have to agree about what a status means and looks like. */
export const TRANSCRIPT_STATUS_BLOCK: Record<
  ChainSessionStatusBlock,
  { label: string; tone: 'neutral' | 'warning' | 'bad'; icon: typeof APP_ICONS.warning | null }
> = {
  ok: { label: '', tone: 'neutral', icon: null },
  empty: {
    label: 'empty',
    tone: 'neutral',
    icon: FileText,
  },
  reconstructed: {
    label: 'prompts only',
    tone: 'warning',
    icon: History,
  },
  unavailable: {
    label: 'unavailable',
    tone: 'bad',
    icon: APP_ICONS.warning,
  },
}
