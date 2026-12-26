import { isInHiddenFolderBlock } from '@/services/lego_blocks/units/hiddenFoldersBlock'
import { useEffect, useRef, useState } from 'react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { useUniversalSearchBlock } from '@/components/lego_blocks/hooks/shared/useUniversalSearchBlock'
import { PopoverBlock } from '@/components/lego_blocks/units/ui/PopoverBlock'
import { useCanvasThemeBlock } from '@/components/lego_blocks/hooks/shared/useCanvasThemeBlock'
import { listMarkdownPaths } from '@/services/orchestrators/fileSystemOrch'
import { InputBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'

interface NoteSearchItem {
  filePath: string
  label: string
}

interface Props {
  /** Where on the window it opens. */
  position: { x: number; y: number }
  onClose: () => void
  onPick: (filePath: string) => void
}

const POPOVER_WIDTH = 360
const RESULT_LIMIT = 8

function pathToLabel(path: string): string {
  const name = path.split('/').pop() ?? path
  return name.replace(/\.md$/i, '')
}

export default function CanvasSearchBarBlock({
  position,
  onClose,
  onPick,
}: Props) {
  const theme = useCanvasThemeBlock()
  const [query, setQuery] = useState('')
  const [items, setItems] = useState<NoteSearchItem[]>([])
  const inputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    const t = setTimeout(() => inputRef.current?.focus(), 10)
    return () => clearTimeout(t)
  }, [])

  useEffect(() => {
    let cancelled = false
    void listMarkdownPaths().then(paths => {
      if (cancelled) return
      const seen = new Set<string>()
      const next: NoteSearchItem[] = []
      for (const raw of paths) {
        const p = raw.trim()
        if (!p || seen.has(p) || isInHiddenFolderBlock(p)) continue
        seen.add(p)
        next.push({ filePath: p, label: pathToLabel(p) })
      }
      setItems(next)
    })
    return () => {
      cancelled = true
    }
  }, [])

  const {
    filteredItems,
    highlightIndex,
    setHighlightIndex,
    selectItem,
    handleKeyboardNav,
  } = useUniversalSearchBlock<NoteSearchItem>({
    items,
    query,
    limit: RESULT_LIMIT,
    getKey: it => it.filePath,
    getCandidates: it => [it.label, it.filePath],
    onSelect: it => onPick(it.filePath),
  })

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      onClose()
      return
    }
    handleKeyboardNav(e)
  }

  return (
    <PopoverBlock anchor={position} onClose={onClose} label="Add a note" width={POPOVER_WIDTH} layer={200} scroll={false} className="rounded-[10px]">
    <div className="flex flex-col overflow-hidden rounded-[inherit]" style={{ background: theme.popoverBg, border: `1px solid ${theme.popoverBorder}` }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          padding: '10px 12px',
          borderBottom: filteredItems.length > 0 ? `1px solid ${theme.popoverBorder}` : 'none',
        }}
      >
        <APP_ICONS.search size={14} style={{ color: theme.popoverTextMuted }} />
        <InputBlock bare
          ref={inputRef}
          value={query}
          onChange={e => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Search Thinking Space…"
          style={{
            flex: 1,
            background: 'transparent',
            border: 'none',
            outline: 'none',
            color: theme.popoverText,
            fontSize: 13,
            fontFamily: 'inherit',
          }}
        />
      </div>
      {filteredItems.length > 0 && (
        <div className="min-h-0 overscroll-contain" style={{ maxHeight: 260, overflowY: 'auto' }}>
          {filteredItems.map((r, i) => (
            <button
              key={r.filePath}
              onClick={() => selectItem(r)}
              onMouseEnter={() => setHighlightIndex(i)}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'flex-start',
                width: '100%',
                padding: '8px 12px',
                border: 'none',
                background: i === highlightIndex ? theme.popoverHighlight : 'transparent',
                color: theme.popoverText,
                cursor: 'default',
                textAlign: 'left',
                gap: 1,
              }}
            >
              <div style={{ fontSize: 12, fontWeight: 500 }}>{r.label}</div>
              <div
                style={{
                  fontSize: 10,
                  color: theme.popoverTextMuted,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  maxWidth: '100%',
                }}
              >
                {r.filePath}
              </div>
            </button>
          ))}
        </div>
      )}
      {query && filteredItems.length === 0 && (
        <div style={{ padding: '8px 12px', color: theme.popoverTextMuted, fontSize: 12 }}>
          no matches
        </div>
      )}
    </div>
    </PopoverBlock>
  )
}
