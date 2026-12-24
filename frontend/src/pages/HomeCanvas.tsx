import ExampleTabsMentionBlock from '@/components/lego_blocks/integrations/ExampleTabsMentionBlock'
import HomeFirstNoteBlock from '@/components/lego_blocks/integrations/HomeFirstNoteBlock'
import { useBeforeFirstNoteBlock } from '@/components/lego_blocks/hooks/shared/useBeforeFirstNoteBlock'
import HomeCanvasOrch from '@/components/orchestrators/HomeCanvasOrch'

export default function HomeCanvas() {
  if (useBeforeFirstNoteBlock()) return <HomeFirstNoteBlock />
  return <><HomeCanvasOrch /><ExampleTabsMentionBlock /></>
}
