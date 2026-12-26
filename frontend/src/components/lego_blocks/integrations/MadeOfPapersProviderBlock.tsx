import { lazy, Suspense, useCallback, type ReactNode } from 'react'
import { MadeOfPapersContextBlock, type DrawMadeOfPapersBlock } from '@/components/lego_blocks/hooks/units/useMadeOfPapersBlock'
import { LoadingStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'

const MadeOfPapersBlock = lazy(() => import('@/components/lego_blocks/integrations/MadeOfPapersBlock'))

/** Round a workspace's page, so that a figure on it can show the papers behind it, out of this tab's folders. */
export function MadeOfPapersProviderBlock({ tab, children }: { tab?: string; children: ReactNode }) {
  const draw = useCallback<DrawMadeOfPapersBlock>(papers => <Suspense fallback={<LoadingStateBlock />}><MadeOfPapersBlock papers={papers} tab={tab} /></Suspense>, [tab])
  return <MadeOfPapersContextBlock.Provider value={draw}>{children}</MadeOfPapersContextBlock.Provider>
}
