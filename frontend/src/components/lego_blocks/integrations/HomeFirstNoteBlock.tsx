import HomeWelcomeBlock from '@/components/lego_blocks/integrations/HomeWelcomeBlock'
import MoonSceneFitBlock from '@/components/lego_blocks/units/MoonSceneFitBlock'
import SkyBackdropBlock from '@/components/lego_blocks/units/SkyBackdropBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { useCanvasThemeBlock } from '@/components/lego_blocks/hooks/shared/useCanvasThemeBlock'
import { requestAppBlock } from '@/services/lego_blocks/units/appRequestsBlock'

/** Home before the first note: a question and one button (useBeforeFirstNoteBlock says when). */
export default function HomeFirstNoteBlock() {
  const theme = useCanvasThemeBlock({ followPhase: false })
  return (
    <div className="relative isolate ltm-page ltm-page-edge-bleed">
      <SkyBackdropBlock theme={theme} />
      <div className="relative z-10 flex min-h-[calc(100svh-7rem)] flex-col items-center justify-center px-6">
        <div className="w-full max-w-3xl">
          <MoonSceneFitBlock says="What's on your mind?" />
          <div className="mt-6"><HomeWelcomeBlock theme={theme} /></div>
        </div>
        <Button size="lg" className="mt-10" onClick={() => requestAppBlock('new-note')}>Write your first note</Button>
      </div>
    </div>
  )
}
