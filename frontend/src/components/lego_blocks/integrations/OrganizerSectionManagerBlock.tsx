import { useCallback, useEffect, useRef, useState } from 'react'
import InlineEditorBlock, { preloadInlineEditorBlock } from '@/components/lego_blocks/units/ui/InlineEditorBlock'
import { ChevronDown, ChevronUp, Plus } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import {
  createSectionOrch,
  deleteSectionOrch,
  listManagedSectionsOrch,
  renameSectionOrch,
  reorderSectionOrch,
  type ManagedSection,
} from '@/services/orchestrators/aiActivityUndertakingOrch'

// Manage the project's sections — create, rename, reorder, delete. Sections are
// the one level of grouping in the index; this is the only surface that writes
// them (re-filing an undertaking is a separate edit on the undertaking side).
// Deletion is refused while a section still holds undertakings, so nothing is
// silently orphaned into "Unfiled".

interface Props {
  projectId: string
  /** Called after any successful change so the index behind this reloads. */
  onChanged: () => void
}

export default function OrganizerSectionManagerBlock({ projectId, onChanged }: Props) {
  const [sections, setSections] = useState<ManagedSection[]>([])
  const [loading, setLoading] = useState(true)
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [newTitle, setNewTitle] = useState('')
  const [error, setError] = useState<string | null>(null)
  // Enter renames and focus stays; the blur that follows must not rename twice.
  const renamingRef = useRef<string | null>(null)
  useEffect(() => { preloadInlineEditorBlock() }, [])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setSections(await listManagedSectionsOrch(projectId))
    } finally {
      setLoading(false)
    }
  }, [projectId])

  useEffect(() => { void load() }, [load])

  // Run one mutation, surface its error inline, then refresh both this list and
  // the index behind it.
  const run = useCallback(async (key: string, fn: () => Promise<unknown>) => {
    setBusyKey(key)
    setError(null)
    try {
      await fn()
      await load()
      onChanged()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusyKey(null)
    }
  }, [load, onChanged])

  const rename = (s: ManagedSection, title: string) => {
    const attempt = `${s.key}\n${title.trim()}`
    if (!title.trim() || title.trim() === s.title || renamingRef.current === attempt) return
    renamingRef.current = attempt
    void run(s.key, () => renameSectionOrch(projectId, s.key, title)).finally(() => {
      if (renamingRef.current === attempt) renamingRef.current = null
    })
  }
  const move = (s: ManagedSection, direction: 'up' | 'down') =>
    void run(s.key, () => reorderSectionOrch(projectId, s.key, direction))
  const remove = (s: ManagedSection) => void run(s.key, () => deleteSectionOrch(projectId, s.key))
  const add = () => {
    const t = newTitle.trim()
    if (!t) return
    setNewTitle('')
    void run('__new__', () => createSectionOrch(projectId, t))
  }

  return (
    <div className="mb-4 rounded-lg border border-border/60 bg-muted/20 p-3">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-caption font-semibold uppercase tracking-[0.14em] text-muted-foreground">Sections</h3>
        {loading && <APP_ICONS.loading className="h-3.5 w-3.5 animate-spin text-muted-foreground/60" />}
      </div>

      {error && <p className="mb-2 text-caption text-destructive">{error}</p>}

      <ul className="space-y-1">
        {sections.map((s, i) => {
          const busy = busyKey === s.key
          return (
            <li key={s.key} className="flex items-center gap-1.5">
              <div className="flex flex-col">
                <button
                  type="button"
                  onClick={() => move(s, 'up')}
                  disabled={i === 0 || busy}
                  className="text-muted-foreground/50 hover:text-foreground disabled:opacity-25"
                  aria-label="Move up"
                >
                  <ChevronUp className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => move(s, 'down')}
                  disabled={i === sections.length - 1 || busy}
                  className="text-muted-foreground/50 hover:text-foreground disabled:opacity-25"
                  aria-label="Move down"
                >
                  <ChevronDown className="h-3 w-3" />
                </button>
              </div>

              <InlineEditorBlock
                value={s.title}
                key={`${s.key}-${s.title}`}
                onCommit={v => rename(s, v)}
                onBlur={v => rename(s, v)}
                disabled={busy}
                markdown={false}
                ariaLabel="Section name"
                className="min-w-0 flex-1 overflow-hidden rounded-md border border-transparent bg-transparent px-2 py-1 text-sm hover:border-border/60 focus-within:border-ring focus-within:bg-background"
              />

              <span
                className="shrink-0 text-caption tabular-nums text-muted-foreground/50"
                title={`${s.count} undertaking${s.count === 1 ? '' : 's'} filed here`}
              >
                {s.count}
              </span>

              <button
                type="button"
                onClick={() => remove(s)}
                disabled={busy || s.count > 0}
                title={s.count > 0 ? 'Move its undertakings before deleting' : 'Delete section'}
                className="shrink-0 rounded p-1 text-muted-foreground/50 hover:text-destructive disabled:cursor-not-allowed disabled:opacity-25 disabled:hover:text-muted-foreground/50"
                aria-label="Delete section"
              >
                {busy ? <APP_ICONS.loading className="h-3.5 w-3.5 animate-spin" /> : <APP_ICONS.delete className="h-3.5 w-3.5" />}
              </button>
            </li>
          )
        })}
        {!loading && sections.length === 0 && (
          <li className="px-2 py-1 text-caption text-muted-foreground/50">No sections yet — add the first below.</li>
        )}
      </ul>

      <div className="mt-2 flex items-center gap-1.5 border-t border-border/50 pt-2">
        <InlineEditorBlock
          value={newTitle}
          onChange={setNewTitle}
          onCommit={add}
          placeholder="New section…"
          ariaLabel="New section"
          markdown={false}
          className="min-w-0 flex-1 overflow-hidden rounded-md border border-input bg-background px-2 py-1 text-sm focus-within:border-ring"
        />
        <button
          type="button"
          onClick={add}
          disabled={!newTitle.trim() || busyKey === '__new__'}
          className="inline-flex items-center gap-1 rounded-md border border-input px-2 py-1 text-xs font-medium hover:bg-muted disabled:opacity-50"
        >
          {busyKey === '__new__' ? <APP_ICONS.loading className="h-3 w-3 animate-spin" /> : <Plus className="h-3 w-3" />}
          Add
        </button>
      </div>
    </div>
  )
}
