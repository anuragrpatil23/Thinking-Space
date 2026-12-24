import { useEffect, useRef } from 'react'
import { appLocaleBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import { rssTextParagraphsBlock } from '@/services/lego_blocks/units/rssFeedTextBlock'
import type { RssFeedItemBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import type { UrlDocumentScrollerBlock } from './UrlDocumentBlock'
import { cn } from '@/lib/utils'

/** The article's own text from the cache, for feeds whose links need a login.
 *  Paragraphs are the blank-line-separated blocks the outside tool wrote. */
export default function RssArticleTextBlock({ item, native = false, titled = true, sourceLabel, scrollerRef }: {
  item: RssFeedItemBlock
  native?: boolean
  /** Off where the title, source and time already stand above */
  titled?: boolean
  sourceLabel?: string
  /** ↑/↓ and Page Up/Down scroll this text, as they scroll a page */
  scrollerRef?: React.MutableRefObject<UrlDocumentScrollerBlock | null>
}) {
  const textScrollRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!scrollerRef) return
    scrollerRef.current = (deltaPx: number) => { textScrollRef.current?.scrollBy({ top: deltaPx, behavior: 'smooth' }) }
    return () => { scrollerRef.current = null }
  }, [scrollerRef])
  const paragraphs = rssTextParagraphsBlock(item.description)
  const when = item.pubDate ? new Date(item.pubDate).toLocaleDateString(appLocaleBlock(), { year: 'numeric', month: 'short', day: 'numeric' }) : null
  // Native: read like a publication — source and date in small caps above a
  // serif title, serif body, the original linked quietly at the end
  if (native) {
    return (
      <div ref={textScrollRef} className="absolute inset-0 overflow-y-auto">
        <article className={cn('ltm-read pb-16', titled ? 'mx-auto max-w-[680px] px-6 pt-10' : 'max-w-[736px] px-7 pt-5')}>
          {titled && (
            <>
              <p className="text-label font-medium text-muted-foreground">
                {[sourceLabel, when].filter(Boolean).join(' · ')}
              </p>
              <h1 className="mb-7 mt-2 font-serif text-3xl leading-[1.15] tracking-[-0.01em] text-foreground">{item.title}</h1>
            </>
          )}
          <div className="space-y-5 font-serif text-section leading-[calc(1.3+0.35*var(--grow-ease,1))] text-foreground/90">
            {paragraphs.map((p, i) => <p key={i}>{p}</p>)}
          </div>
          {item.link && (
            <a href={item.link} target="_blank" rel="noreferrer" className="mt-10 inline-block text-label text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">
              Open the original ›
            </a>
          )}
        </article>
      </div>
    )
  }
  return (
    <div ref={textScrollRef} className="absolute inset-0 overflow-y-auto">
      <article className="ltm-read mx-auto max-w-[680px] px-6 py-8">
        <h1 className="text-page font-semibold leading-tight text-foreground">{item.title}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-3 text-label text-muted-foreground">
          {when && <span>{when}</span>}
          {item.link && (
            <a href={item.link} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-foreground">
              Open the original
            </a>
          )}
        </div>
        <div className="mt-6 space-y-4 text-title leading-[calc(1.3+0.325*var(--grow-ease,1))] text-foreground">
          {paragraphs.map((p, i) => <p key={i}>{p}</p>)}
        </div>
      </article>
    </div>
  )
}
