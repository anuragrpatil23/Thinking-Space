import { useCallback, useMemo, useState } from 'react'
import { engineClientBlock, engineInfoBlock, switchEngineBlock } from '@/services/lego_blocks/integrations/engineClientBlock'
import { showTabErrorNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import type { EngineCallsBlock } from '../../../../electron/src/lego_blocks/engineTypesBlock'

export interface UseTabEngineBlock<Calls extends EngineCallsBlock> {
  /** False on the phone, in a browser, or when this copy of the app was built without the engine. */
  available: boolean
  /** Its calls; null until the person has said yes. The tab must work without them. */
  engine: Calls | null
  /** What it does, in the engine's own words: show it beside the button that turns it on. */
  does: string
  /** Asks the person in the app's own window. Call it from a button, never by itself. */
  turnOn: () => Promise<boolean>
  turnOff: () => Promise<void>
}

/** The tab's engine (its `engine.ts`): off until the person says yes. */
export function useTabEngineBlock<Calls extends EngineCallsBlock>(tab: string): UseTabEngineBlock<Calls> {
  const [on, setOn] = useState(() => engineInfoBlock(tab)?.on ?? false)
  const info = engineInfoBlock(tab)

  const turn = useCallback(async (next: boolean) => {
    try {
      const now = await switchEngineBlock(tab, next)
      setOn(now)
      return now
    } catch (error) {
      showTabErrorNoticeBlock('Could not change this', error)
      return engineInfoBlock(tab)?.on ?? false
    }
  }, [tab])

  return {
    available: info !== null,
    engine: useMemo(() => (on ? engineClientBlock<Calls>(tab) : null), [on, tab]),
    does: info?.does ?? '',
    turnOn: useCallback(() => turn(true), [turn]),
    turnOff: useCallback(async () => { await turn(false) }, [turn]),
  }
}
