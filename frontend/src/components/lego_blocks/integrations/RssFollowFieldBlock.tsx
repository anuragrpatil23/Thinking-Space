import { useId, useState } from 'react'
import { loadRssFeedsBlock } from '@/components/lego_blocks/hooks/shared/useRssFeedsBlock'
import { SettingsTextInputBlock } from '@/components/lego_blocks/units/SettingsTextInputBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { cn } from '@/lib/utils'
import { showTabNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import { followRssFeedOrch } from '@/services/orchestrators/rssFollowOrch'

/**
 * The one field to follow a feed with, in Settings ▸ Feed and on the empty Feed
 * page. The address is checked before it joins; what is wrong with it is said
 * under the field, and what was typed stays.
 */
export default function RssFollowFieldBlock({ onFollowed, autoFocus = false, className }: { onFollowed?: () => void; autoFocus?: boolean; className?: string }) {
  const [typed, setTyped] = useState('')
  const [isAsking, setIsAsking] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const said = useId()
  const follow = async () => {
    if (!typed.trim() || isAsking) return
    setIsAsking(true)
    setProblem(null)
    try {
      const { feed, outcome } = await followRssFeedOrch(typed)
      setTyped('')
      showTabNoticeBlock({
        text: outcome === 'already' ? `You follow ${feed.title} already.` : outcome === 'unchecked' ? `${feed.title} is kept, and not fetched yet: it could not be reached.` : `Following ${feed.title}.`,
        tone: outcome === 'followed' ? 'good' : undefined,
      })
      onFollowed?.()
      void loadRssFeedsBlock()
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error))
    } finally {
      setIsAsking(false)
    }
  }
  return (
    <div className={cn('text-left', className)}>
      <div className="flex items-center gap-2" aria-describedby={problem ? said : undefined}>
        <SettingsTextInputBlock value={typed} onChange={(next) => { setTyped(next); setProblem(null) }} onCommit={() => { void follow() }} placeholder="Paste a site’s address" ariaLabel="Feed address" inputMode="url" autoFocus={autoFocus} className="min-w-0 flex-1" />
        <Button type="button" variant="outline" onClick={() => { void follow() }} disabled={!isAsking && !typed.trim()} busy={isAsking}>Follow</Button>
      </div>
      {problem && <p id={said} role="alert" className="mt-1.5 text-label text-destructive">{problem}</p>}
    </div>
  )
}
