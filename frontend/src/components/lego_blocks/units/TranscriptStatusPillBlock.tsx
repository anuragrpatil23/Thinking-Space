import ChipBadgeBlock from '@/components/lego_blocks/units/ChipBadgeBlock'
import { TRANSCRIPT_STATUS_BLOCK } from '@/components/lego_blocks/units/transcriptSessionStatusBlock'
import type { ChainSessionStatusBlock } from '@/services/lego_blocks/integrations/getChainTranscriptBlock'

/** Says that a session cannot be read whole; nothing when it can. */
export default function TranscriptStatusPillBlock({ status }: { status: ChainSessionStatusBlock }) {
  const meta = TRANSCRIPT_STATUS_BLOCK[status]
  if (!meta.icon) return null
  return <ChipBadgeBlock tone={meta.tone} size="sm" icon={meta.icon}>{meta.label}</ChipBadgeBlock>
}
