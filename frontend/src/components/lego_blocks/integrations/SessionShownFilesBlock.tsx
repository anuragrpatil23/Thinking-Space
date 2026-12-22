import { useCallback, useEffect, useRef, useState } from 'react'
import { useVisibleIntervalBlock } from '@/components/lego_blocks/hooks/shared/useVisibleIntervalBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { DialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'
import { InspectorSectionBlock } from '@/components/lego_blocks/units/ui/InspectorPanelBlock'
import { formatTabTimeAgoBlock } from '@/services/lego_blocks/units/tabFormatBlock'
import { canSeeShownFilesOrch, listSessionShownFilesOrch, readSessionShownPictureOrch, type SessionShownFileBlock } from '@/services/orchestrators/sessionShownFilesOrch'

const LOOK_AGAIN_MS = 5_000
const OLDER_SHOWN = 8
const LARGE_PX = 1500

/**
 * The pictures a Claude Code session showed the person: the newest one in
 * sight, the earlier ones by name, each with the number it came in. They are
 * temporary, so one that was cleared keeps its line and says so.
 */
export function SessionShownFilesBlock({ sessionId, label, since, until }: {
  sessionId: string
  label: string
  /** Only what was shown from this moment, and up to that one: a session can work on several things. */
  since?: string | null
  until?: string | null
}) {
  const available = canSeeShownFilesOrch()
  const [all, setFiles] = useState<SessionShownFileBlock[]>([])
  const [large, setLarge] = useState<string | null>(null)
  const [isWhole, setWhole] = useState(false)
  const isHere = useRef(true)
  useEffect(() => { isHere.current = true; return () => { isHere.current = false } }, [])

  const look = useCallback(() => {
    void listSessionShownFilesOrch(sessionId)
      // The same list when nothing changed, so that nothing is drawn again.
      .then((found) => { if (isHere.current) setFiles(current => (JSON.stringify(current) === JSON.stringify(found) ? current : found)) })
      // An extra: a look that failed leaves what was there.
      .catch(() => undefined)
  }, [sessionId])
  useEffect(() => { if (available) look() }, [available, look])
  useVisibleIntervalBlock(look, available ? LOOK_AGAIN_MS : null)

  const files = all.filter(file => (!since || file.at >= since) && (!until || file.at <= until))
  if (files.length === 0) return null
  const newest = files.find(file => file.canShow)
  const others = files.filter(file => file !== newest)
  const pictures = files.filter(file => file.canShow)
  const at = pictures.findIndex(file => file.key === large)
  const open = pictures[at]
  return (
    <InspectorSectionBlock label={label}>
      {newest && (
        // The whole picture opens it; no kit button has this shape.
        <button type="button" aria-label={`Make ${newest.number} large`} onClick={() => setLarge(newest.key)} className="block w-full overflow-hidden rounded-lg text-left outline-none ring-1 ring-border focus-visible:ring-2 focus-visible:ring-ring">
          <PictureBlock sessionId={sessionId} file={newest} />
        </button>
      )}
      {newest && <CaptionBlock file={newest} />}
      <ul className="mt-2">
        {(isWhole ? others : others.slice(0, OLDER_SHOWN)).map(file => (
          <li key={file.key}>
            <button type="button" disabled={!file.canShow} title={file.caption ?? undefined} onClick={() => setLarge(file.key)} className="flex w-full items-baseline gap-2 rounded-md px-1 py-1 text-left text-body outline-none enabled:hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring">
              <span className="w-5 shrink-0 text-right tabular-nums text-muted-foreground">{file.number}</span>
              <span className={`min-w-0 flex-1 truncate ${file.canShow ? 'text-foreground' : 'text-muted-foreground'}`}>{file.name}</span>
              <span className="shrink-0 text-label text-muted-foreground">{file.canShow ? formatTabTimeAgoBlock(file.at) : 'Not a picture, or cleared'}</span>
            </button>
          </li>
        ))}
      </ul>
      {!isWhole && others.length > OLDER_SHOWN && <Button variant="ghost" size="sm" onClick={() => setWhole(true)}>Show all {files.length}</Button>}
      {open && (
        <DialogBlock
          title={`${open.number}. ${open.name}`}
          description={open.caption}
          width={LARGE_PX}
          onClose={() => setLarge(null)}
          footer={(
            <>
              <Button variant="ghost" disabled={at === pictures.length - 1} onClick={() => setLarge(pictures[at + 1].key)}>Earlier</Button>
              <Button variant="ghost" disabled={at === 0} onClick={() => setLarge(pictures[at - 1].key)}>Later</Button>
              <Button onClick={() => setLarge(null)}>Close</Button>
            </>
          )}
        >
          <PictureBlock key={open.key} sessionId={sessionId} file={open} />
        </DialogBlock>
      )}
    </InspectorSectionBlock>
  )
}

function CaptionBlock({ file }: { file: SessionShownFileBlock }) {
  return (
    <p className="mt-2 text-body leading-snug text-foreground">
      <span className="font-semibold">{file.number}.</span> {file.caption ?? file.name} <span className="text-label text-muted-foreground">{formatTabTimeAgoBlock(file.at)}</span>
    </p>
  )
}

function PictureBlock({ sessionId, file }: { sessionId: string; file: SessionShownFileBlock }) {
  const [state, setState] = useState<{ key: string; address?: string; problem?: string } | null>(null)
  useEffect(() => {
    let isCurrent = true
    readSessionShownPictureOrch(sessionId, file.key)
      .then(address => ({ key: file.key, address }), (cause: unknown) => ({ key: file.key, problem: cause instanceof Error ? cause.message : String(cause) }))
      .then((next) => { if (isCurrent) setState(next) })
    return () => { isCurrent = false }
  }, [sessionId, file.key])
  // The last picture stays until the next has come, so the page does not jump.
  if (state?.address) return <img src={state.address} alt={file.caption ?? file.name} className="block w-full" />
  return <span className="block bg-muted px-3 py-8 text-center text-body text-muted-foreground">{state?.problem ?? 'Loading…'}</span>
}
