import { ThumbsDown, ThumbsUp } from 'lucide-react'
import type { Laptop } from './laptopsBlock'

/** What the person liked and did not, a line each. Shown beside the figures and never counted: that is theirs to weigh. */
export default function LikesBlock({ laptop, only }: { laptop: Laptop; only?: 'likes' | 'dislikes' }) {
  const lines = (['likes', 'dislikes'] as const).filter(kind => !only || only === kind).flatMap(kind => laptop[kind].map(text => ({ kind, text })))
  if (lines.length === 0) return null
  return (
    <ul className="flex flex-col gap-1 text-left text-body">
      {lines.map(({ kind, text }) => {
        const Icon = kind === 'likes' ? ThumbsUp : ThumbsDown
        return <li key={`${kind} ${text}`} className="flex items-start gap-2"><Icon aria-label={kind === 'likes' ? 'Liked' : 'Not liked'} className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />{text}</li>
      })}
    </ul>
  )
}
