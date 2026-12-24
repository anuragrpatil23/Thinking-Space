import { useEffect, useState } from 'react'
import { InputBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'
import { StateLineBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { cn } from '@/lib/utils'
import { readGoogleDriveAuthOrch } from '@/services/orchestrators/googleDriveAuthOrch'
import {
  listGoogleDriveDocumentsOrch,
  listGoogleDriveSheetsOrch,
  type GoogleDriveFilePickerItemOrch,
} from '@/services/orchestrators/googleDrivePickerOrch'

const SEARCH_PAUSE_MS_BLOCK = 220

const KINDS_BLOCK = {
  doc: { plural: 'Docs', list: listGoogleDriveDocumentsOrch, path: 'document' },
  sheet: { plural: 'Sheets', list: listGoogleDriveSheetsOrch, path: 'spreadsheets' },
} as const

/* Linking a file of the vault to a Google Doc or Sheet: found in Drive by
   name. Optional, so without a Google connection it only says where to make
   one. The fields to fill in by hand are the caller's. */
export function GoogleDrivePickerBlock({ kind, pageSize = 24, onPick, manual, className }: {
  kind: keyof typeof KINDS_BLOCK
  pageSize?: number
  onPick: (file: { id: string; title: string; openUrl: string }) => void
  /** Whether the fields to fill in by hand show, where they can be hidden. */
  manual?: { shown: boolean; onToggle: () => void }
  className?: string
}) {
  const { plural, list, path } = KINDS_BLOCK[kind]
  const [connected] = useState(() => Boolean(readGoogleDriveAuthOrch()?.accessToken))
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [items, setItems] = useState<GoogleDriveFilePickerItemOrch[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    let current = true
    const timer = window.setTimeout(async () => {
      setLoading(true)
      setError(null)
      try {
        const found = await list({ query: query.trim(), pageSize })
        if (current) setItems(found)
      } catch (err) {
        if (!current) return
        setItems([])
        setError(err instanceof Error ? err.message : `Failed to load Google ${plural} from Drive`)
      } finally {
        if (current) setLoading(false)
      }
    }, SEARCH_PAUSE_MS_BLOCK)
    return () => {
      current = false
      window.clearTimeout(timer)
    }
  }, [list, open, pageSize, plural, query])

  const pick = (item: GoogleDriveFilePickerItemOrch) => {
    onPick({
      id: item.id,
      title: item.name,
      openUrl: item.webViewLink || `https://docs.google.com/${path}/d/${encodeURIComponent(item.id)}/edit`,
    })
    setOpen(false)
    setQuery('')
    setError(null)
  }

  return (
    <div className={cn('space-y-2 rounded-md border border-border/60 bg-background/65 p-2.5', className)}>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => setOpen((shown) => !shown)} disabled={!connected}>
          {open ? `Hide Drive ${plural}` : 'Pick from Drive'}
        </Button>
        {manual && (
          <Button type="button" variant="outline" size="sm" onClick={manual.onToggle}>
            {manual.shown ? 'Hide Advanced' : 'Show Advanced'}
          </Button>
        )}
      </div>

      {open && (
        <div className="space-y-2">
          <InputBlock
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={`Search Google ${plural}`}
            className="h-8 w-full px-2 text-label leading-4"
          />
          <div className="max-h-44 overflow-auto rounded-md border border-border/60 bg-background/70">
            {loading && <StateLineBlock kind="waiting">Asking Google for your {plural.toLowerCase()}</StateLineBlock>}
            {!loading && items.length === 0 && <StateLineBlock kind="empty">No Google {plural} with that name.</StateLineBlock>}
            {!loading && items.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => pick(item)}
                className="flex w-full items-center justify-between gap-3 border-b border-border/40 px-2.5 py-2 text-left text-label leading-4 last:border-b-0 hover:bg-muted/60"
              >
                <span className="min-w-0 truncate">{item.name}</span>
                <span className="shrink-0 text-micro text-muted-foreground">{item.id.slice(0, 8)}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {error && <StateLineBlock kind="failed" inline>{error}</StateLineBlock>}

      {!connected && (
        <div className="text-caption text-muted-foreground">
          Connect Google in Settings {'>'} Connections only if you want Drive picker. Opening/editing {plural.toLowerCase()} does not require OAuth setup here.
        </div>
      )}
    </div>
  )
}
