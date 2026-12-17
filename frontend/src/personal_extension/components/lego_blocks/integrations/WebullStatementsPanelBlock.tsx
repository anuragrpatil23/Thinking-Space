// Track record → Statements: every Webull statement in the vault (newest first),
// with the months missing and those the CSVs have not read yet, and a place to
// drop new ones. The app does the bookkeeping: a dropped PDF that is already
// here (same bytes, filed or in the inbox) is skipped, a different file with a
// taken name gets a number, and the rest go into statements/inbox/ as they were
// downloaded. The app never looks inside a PDF: an agent reads each one (which
// account, which month), files it and turns it into the CSVs, from the prompt
// this panel copies; the table follows along as the files land.
import { useCallback, useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { useStatementsChangedBlock } from '@/personal_extension/components/lego_blocks/hooks/useStatementsChangedBlock'
import { WorkspacePanelBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { DataTableBlock } from '@/components/kit'
import {
  statementFoldersBlock,
  statementAccountsBlock,
  statementRowsBlock,
  statementsAgentPromptBlock,
  type StatementAccountBlock,
  type StatementFolderBlock,
  type StatementRowBlock,
} from '@/personal_extension/services/lego_blocks/units/webullStatementsBlock'

const monthWord = (ym: string) => (/^\d{4}-\d{2}$/.test(ym) ? new Date(`${ym}-15T12:00:00`).toLocaleDateString('en-US', { month: 'short', year: 'numeric' }) : ym)
const dayWord = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

type StatusBlock = StatementRowBlock['status'] | 'unsorted'
const STATUS_TONE: Record<StatusBlock, { label: string; dot: string; tint: string }> = {
  unsorted: { label: 'Not read yet', dot: 'bg-violet-500', tint: 'bg-violet-50 dark:bg-violet-500/10' },
  read: { label: 'Read', dot: 'bg-emerald-500', tint: 'bg-success/10' },
  waiting: { label: 'Not read yet', dot: 'bg-sky-500', tint: 'bg-sky-50 dark:bg-sky-500/10' },
  missing: { label: 'Missing', dot: 'bg-amber-500', tint: 'bg-warning/10' },
  filed: { label: 'Filed', dot: 'bg-zinc-400', tint: 'bg-muted' },
}

function StatusChipBlock({ status }: { status: StatusBlock }) {
  const t = STATUS_TONE[status]
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-label font-medium text-foreground/80', t.tint)}>
      <span className={cn('h-[7px] w-[7px] rounded-full', t.dot)} />{t.label}
    </span>
  )
}

const hashOf = async (data: ArrayBuffer) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', data))).map(b => b.toString(16).padStart(2, '0')).join('')

/** A row of the statements table: a file waiting in the inbox, or a statement already filed. */
type StatementTableRowBlock =
  | { kind: 'inbox'; key: string; name: string }
  | { kind: 'statement'; key: string; row: StatementRowBlock }

export default function WebullStatementsPanelBlock({ executionRoot, onOpenFile }: { executionRoot: string; onOpenFile: (path: string) => void }) {
  const root = `${executionRoot.replace(/\/+$/, '')}/statements`
  const [accounts, setAccounts] = useState<StatementAccountBlock[] | null>(null)
  const [rows, setRows] = useState<StatementRowBlock[]>([])
  const [inbox, setInbox] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  // What a drop did; a skipped duplicate names the file it copies, to open and compare.
  const [notes, setNotes] = useState<Array<{ text: string; dupOf?: { path: string; label: string } }>>([])
  const [saving, setSaving] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [copied, setCopied] = useState(false)
  const input = useRef<HTMLInputElement | null>(null)
  // Each file's content hash, kept per path: a statement dropped again is caught by its bytes.
  const hashes = useRef(new Map<string, string>())

  const load = useCallback(async () => {
    const fs = getVaultFS()
    // Every account folder under webull/, a new account type (a Roth IRA) included.
    const folders = statementFoldersBlock(await fs.list(`${root}/webull`).then(l => l.folders).catch(() => [] as string[]))
    const [lists, inboxFiles, periods, trades] = await Promise.all([
      Promise.all(folders.map(f => fs.list(`${root}/webull/${f}`).then(l => l.files).catch(() => [] as string[]))),
      fs.list(`${root}/inbox`).then(l => l.files.filter(f => /\.pdf$/i.test(f)).sort()).catch(() => [] as string[]),
      fs.read(`${root}/webull-statement-periods.csv`).catch(() => null),
      fs.read(`${root}/webull-trades.csv`).catch(() => null),
    ])
    const next = statementAccountsBlock(Object.fromEntries(folders.map((f, i) => [f, lists[i]])) as Record<StatementFolderBlock, string[]>, periods)
    setAccounts(next)
    setRows(statementRowsBlock(next, periods, trades))
    setInbox(inboxFiles)
    return inboxFiles
  }, [root])
  useEffect(() => { void load().catch(err => setError(err instanceof Error ? err.message : String(err))) }, [load])
  // An agent reading the inbox and filing statements: show it as it lands.
  // When the agent takes files out of the inbox, the last drop's notes are history.
  const inboxCount = useRef(0)
  inboxCount.current = inbox.length
  useStatementsChangedBlock(executionRoot, () => {
    const before = inboxCount.current
    void load().then(next => { if (next.length < before) setNotes([]) }).catch(() => undefined)
  }, true)

  const take = async (files: FileList | null) => {
    const all = Array.from(files ?? [])
    const pdfs = all.filter(f => /\.pdf$/i.test(f.name))
    const out: Array<{ text: string; dupOf?: { path: string; label: string } }> = []
    if (all.length > pdfs.length) out.push({ text: `${all.length - pdfs.length} not a PDF, left out.` })
    if (!pdfs.length) { setNotes(out); return }
    setSaving(true)
    setError(null)
    try {
      const fs = getVaultFS()
      // What is already here, by content: filed statements and the inbox.
      const known = new Map<string, { path: string; label: string }>()
      const here = [
        ...rows.filter(r => r.path).map(r => ({ path: `${root}/${r.path}`, label: `${r.path} (${monthWord(r.period)} · ${r.account}, ${r.status === 'read' ? 'read' : 'not read yet'})` })),
        ...inbox.map(name => ({ path: `${root}/inbox/${name}`, label: `inbox/${name} (not read yet)` })),
      ]
      await Promise.all(here.map(async ({ path, label }) => {
        let h = hashes.current.get(path)
        if (!h) {
          const bytes = await fs.readBytes(path).catch(() => null)
          if (!bytes) return
          h = await hashOf(bytes.slice().buffer)
          hashes.current.set(path, h)
        }
        known.set(h, { path, label })
      }))
      const names = new Set(inbox)
      let added = 0
      for (const f of pdfs) {
        const data = await f.arrayBuffer()
        const h = await hashOf(data)
        const dup = known.get(h)
        if (dup) { out.push({ text: `${f.name}: skipped, the same file as`, dupOf: dup }); continue }
        // Keep the download's name; a different file with the same name gets a number.
        let name = f.name
        for (let n = 2; names.has(name); n++) name = f.name.replace(/(\.pdf)$/i, ` ${n}$1`)
        const path = `${root}/inbox/${name}`
        await fs.mkdir(`${root}/inbox`).catch(() => undefined)
        await fs.writeBytes(path, new Uint8Array(data))
        hashes.current.set(path, h)
        known.set(h, { path, label: `inbox/${name} (added just now)` })
        names.add(name)
        added++
      }
      if (added) out.unshift({ text: `${added} ${added === 1 ? 'statement' : 'statements'} added, waiting for an agent to read.` })
      setNotes(out)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setSaving(false)
    }
  }

  // Taking a dropped file back out: only the inbox copy goes, the download stays where it was.
  const remove = async (names: string[]) => {
    const fs = getVaultFS()
    for (const name of names) {
      const path = `${root}/inbox/${name}`
      await fs.delete(path).catch(err => setError(err instanceof Error ? err.message : String(err)))
      hashes.current.delete(path)
    }
    setNotes([])
    await load().catch(() => undefined)
  }

  const waiting = (accounts ?? []).flatMap(a => a.waiting)
  const toDo = inbox.length + waiting.length
  const copyPrompt = async () => {
    await navigator.clipboard.writeText(statementsAgentPromptBlock(root, inbox, waiting)).catch(() => undefined)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1800)
  }

  return (
    <WorkspacePanelBlock className="grid gap-6 p-5 text-body lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="min-w-0 space-y-4">
        {accounts === null ? <p className="text-muted-foreground">Reading the statements folder…</p>
          : rows.length + inbox.length === 0 ? <p className="text-muted-foreground">No statements in {root} yet.</p>
            : (
              <div className="max-h-[320px] overflow-y-auto">
                <DataTableBlock
                  dense
                  rows={[
                    ...inbox.map((name): StatementTableRowBlock => ({ kind: 'inbox', key: `inbox|${name}`, name })),
                    ...rows.map((row): StatementTableRowBlock => ({ kind: 'statement', key: row.key, row })),
                  ]}
                  rowKey={(r) => r.key}
                  onRowClick={(r) => {
                    if (r.kind === 'inbox') onOpenFile(`${root}/inbox/${r.name}`)
                    else if (r.row.path) onOpenFile(`${root}/${r.row.path}`)
                  }}
                  rowClassName={(r) => r.kind === 'statement' && !r.row.path && 'cursor-default'}
                  columns={[
                    {
                      key: 'statement',
                      header: 'Statement',
                      sortValue: false,
                      className: 'max-w-[220px] whitespace-nowrap font-medium tabular-nums',
                      cell: (r) => (r.kind === 'inbox' ? <span className="block truncate" title={r.name}>{r.name}</span> : monthWord(r.row.period)),
                    },
                    {
                      key: 'account',
                      header: 'Account',
                      sortValue: false,
                      className: 'whitespace-nowrap text-muted-foreground',
                      cell: (r) => (r.kind === 'inbox' ? <span className="text-muted-foreground/70">the agent reads which account and month</span> : r.row.account),
                    },
                    {
                      key: 'covers',
                      header: 'Covers',
                      sortValue: false,
                      className: 'whitespace-nowrap tabular-nums text-muted-foreground',
                      cell: (r) => (r.kind === 'statement' && r.row.start && r.row.end ? `${dayWord(r.row.start).replace(/, \d{4}$/, '')} – ${dayWord(r.row.end)}` : ''),
                    },
                    {
                      key: 'trades',
                      header: 'Trades',
                      align: 'right',
                      sortValue: false,
                      className: 'text-muted-foreground',
                      cell: (r) => (r.kind === 'statement' && r.row.status === 'read' ? r.row.trades : ''),
                    },
                    { key: 'status', header: 'Status', sortValue: false, cell: (r) => <StatusChipBlock status={r.kind === 'inbox' ? 'unsorted' : r.row.status} /> },
                  ]}
                />
              </div>
            )}
        {toDo > 0 && (
          <div className="flex flex-wrap items-center gap-3 rounded-[10px] bg-sky-50/70 px-3 py-2.5 dark:bg-sky-500/10">
            <span className="min-w-0 flex-1 text-foreground/80">
              {toDo} {toDo === 1 ? 'statement' : 'statements'} waiting for an agent to read.
            </span>
            <button type="button" onClick={() => { void copyPrompt() }} className="rounded-[8px] bg-foreground px-2.5 py-1 text-xs font-medium text-background hover:bg-zinc-700">
              {copied ? 'Copied' : 'Copy the prompt for an agent'}
            </button>
          </div>
        )}
      </div>

      <div className="min-w-0">
        {/* The drop zone shows what is in it: the files dropped and not read yet, and what the last drop did. */}
        <div
          role="button"
          tabIndex={0}
          aria-disabled={saving}
          onClick={() => { if (!saving) input.current?.click() }}
          onKeyDown={e => { if ((e.key === 'Enter' || e.key === ' ') && !saving) { e.preventDefault(); input.current?.click() } }}
          onDragOver={e => { e.preventDefault(); setDragging(true) }}
          onDragLeave={() => setDragging(false)}
          onDrop={e => { e.preventDefault(); setDragging(false); void take(e.dataTransfer.files) }}
          className={cn(
            'flex h-full min-h-[140px] w-full cursor-pointer flex-col gap-3 rounded-[12px] border border-dashed p-4 transition-colors',
            inbox.length ? 'justify-between' : 'items-center justify-center text-center',
            saving && 'cursor-wait opacity-60',
            dragging ? 'border-sky-500 bg-sky-50/70 dark:bg-sky-500/10' : 'border-border hover:bg-muted/60',
          )}
        >
          {inbox.length > 0 ? (
            <div className="min-w-0 space-y-1.5">
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-label font-medium text-muted-foreground">In the inbox · {inbox.length}</p>
                <button type="button" onClick={e => { e.stopPropagation(); void remove(inbox) }} className="text-label text-muted-foreground hover:text-foreground/90">Remove all</button>
              </div>
              {inbox.map(name => (
                <div key={name} className="flex min-w-0 items-center gap-2">
                  <span className="h-[7px] w-[7px] shrink-0 rounded-full bg-violet-500" />
                  <button type="button" onClick={e => { e.stopPropagation(); onOpenFile(`${root}/inbox/${name}`) }} className="min-w-0 truncate text-left font-medium hover:underline" title={name}>{name}</button>
                  <span className="ml-auto shrink-0 text-label text-muted-foreground/70">waiting for an agent</span>
                  <button type="button" aria-label={`Remove ${name}`} title="Take it out of the inbox (the download stays where it was)" onClick={e => { e.stopPropagation(); void remove([name]) }} className="shrink-0 rounded p-0.5 text-muted-foreground/70 hover:bg-muted hover:text-foreground/80">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          ) : null}
          <div className={cn(inbox.length > 0 && 'border-t border-dashed border-border pt-3')}>
            <p className="font-medium">{saving ? 'Adding…' : inbox.length ? 'Drop more statements' : 'Drop Webull statements here'}</p>
            <p className="text-label text-muted-foreground">as many as you downloaded, or click to choose</p>
            {notes.length > 0 && (
              <div className="mt-2 space-y-0.5 text-label text-muted-foreground" onClick={e => e.stopPropagation()}>
                {notes.map((m, i) => (
                  <p key={i}>
                    {m.text}
                    {m.dupOf && (
                      <> <button type="button" onClick={() => onOpenFile(m.dupOf!.path)} className="text-sky-600 hover:underline dark:text-sky-400">{m.dupOf.label}</button></>
                    )}
                  </p>
                ))}
              </div>
            )}
          </div>
        </div>
        <input ref={input} type="file" multiple accept="application/pdf,.pdf" className="hidden" onChange={e => { const files = e.target.files; void take(files).finally(() => { e.target.value = '' }) }} />
        {error && <p className="mt-2 text-label text-destructive">{error}</p>}
      </div>
    </WorkspacePanelBlock>
  )
}
