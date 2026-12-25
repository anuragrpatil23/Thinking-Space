// Detected projects — the diagnosis half of project setup.
//
// Settings ▸ Projects is where a project is *defined* (name, folders, aliases,
// color). This page is where you see what that definition actually did: every
// project the AI-activity parser found, the working directories behind it, and
// which rung of the precedence ladder claimed it. Nothing here is a second
// definition — the only write is "Make this a project", which hands the
// detected folders to the real Projects list.
//
// The old page let you rename and recolor detected projects with local rules.
// Those rules still run (removing them would drop attribution people rely on),
// but they are shown as legacy: a rename here only relabels the activity views,
// while a real project also owns its chain directory and organizer records.

import { FIELD_FRAME_CLASS_BLOCK, InputBlock, NativeSelectBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'
import { cn } from '@/lib/utils'
import { useEffect, useMemo, useRef, useState } from 'react'
import { InlineEditorBlock, preloadInlineEditorBlock, type InlineEditorBlockHandle } from '@/components/lego_blocks/units/ui/InlineEditorBlock'
import { SettingsGroupBlock, SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { DialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'
import { SettingsOpenRowBlock } from '@/components/lego_blocks/units/SettingsRowPartsBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { useAiActivityBlock } from '@/components/lego_blocks/hooks/shared/useAiActivityBlock'
import { useProjectsBlock } from '@/components/lego_blocks/hooks/shared/useProjectsBlock'
import { getProjectColor } from '@/components/lego_blocks/units/aiActivityColorsBlock'
import { formatTabCountBlock } from '@/services/lego_blocks/units/tabFormatBlock'
import { addProjectBlock } from '@/services/lego_blocks/integrations/projectsStorageBlock'
import { loadProjectRegistryBlock } from '@/services/lego_blocks/integrations/projectRegistryLoaderBlock'
import { projectLabelBlock } from '@/services/lego_blocks/units/projectRegistryBlock'
import {
  explainProjectKeyIssueBlock,
  type ProjectKeyIssueBlock,
} from '@/services/lego_blocks/units/projectBlock'
import {
  autoInferProjectFromPathBlock,
  explainCanonicalProjectBlock,
  readAiActivityMappingBlock,
  writeAiActivityMappingBlock,
  type AiActivityMappingSettings,
  type AiActivityProjectRule,
  type AiActivityRuleMode,
  type ProjectAttributionSourceBlock,
} from '@/services/lego_blocks/units/aiActivityMappingBlock'

const DEFAULT_NEW_COLOR = '#38bdf8'

/** How many working directories a new project adopts as roots. Beyond a
 *  handful they are almost always one-off checkouts, and an over-broad root
 *  set claims other projects' sessions. */
const ADOPT_MAX_ROOTS = 4

/** Folders with no project shown on the page itself; the rest are in "See everything found". */
const FOUND_ROWS_SHOWN = 5

function strokeToHex(stroke: string): string {
  const m = /rgb\((\d+),\s*(\d+),\s*(\d+)\)/.exec(stroke)
  if (!m) return DEFAULT_NEW_COLOR
  const hex = (n: string) => Number(n).toString(16).padStart(2, '0')
  return `#${hex(m[1])}${hex(m[2])}${hex(m[3])}`
}

interface DetectedDirsBlock {
  /** Working directories for this project, busiest first. */
  dirs: string[]
  /** Why this project resolved the way it did, from its busiest session. */
  source: ProjectAttributionSourceBlock
  via: string
}

/** An adoption failure belongs to the row that was clicked, not to the page. */
interface AdoptErrorBlock {
  project: string
  message: string
}

function keyIssueMessageBlock(issue: ProjectKeyIssueBlock, key: string): string {
  switch (issue) {
    case 'empty':
      return 'This name is empty once trimmed, so it cannot be a project address.'
    case 'too-long':
      return `"${key}" is ${key.length} characters — a project address is capped at 64.`
    case 'separator':
      return `"${key}" can't be a project address: it contains a path separator (/ or \\).`
    case 'control':
      return `"${key}" contains an invisible control character, so it can't be a project address. Rename the folder, or map it to a clean name with a rule below.`
    case 'taken':
      return `A project already uses "${key}" as its address. Add this folder to that project in Projects instead.`
  }
}

function attributionTextBlock(source: ProjectAttributionSourceBlock, via: string): string {
  if (source === 'root') return `folder ${via}`
  if (source === 'alias') return `alias "${via}"`
  if (source === 'rule') return `rule "${via}"`
  return 'by the folder’s own name'
}

export default function AiActivityProjectMappingSettingsBlock() {
  const activity = useAiActivityBlock('all', 'both')
  const { projects: defined } = useProjectsBlock()
  const [settings, setSettings] = useState<AiActivityMappingSettings>(() => readAiActivityMappingBlock())
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<AdoptErrorBlock | null>(null)
  const [allOpen, setAllOpen] = useState(false)

  const commit = (next: AiActivityMappingSettings) => {
    setSettings(writeAiActivityMappingBlock(next))
  }

  const definedKeys = useMemo(
    () => new Set(defined.map(p => p.key).filter(Boolean)),
    [defined],
  )

  // Detected (post-mapping) projects, real ones first then noise/unknown.
  const projects = useMemo(() => {
    return [...activity.projects].sort((a, b) => {
      const rank = (p: typeof a) => (p.isUnknown ? 2 : p.isNoise ? 1 : 0)
      const r = rank(a) - rank(b)
      if (r !== 0) return r
      return b.totalMsgs - a.totalMsgs
    })
  }, [activity.projects])

  // The truth behind each project: which working directories its sessions ran
  // in, and which rung of the ladder claimed the busiest of them. Read-only —
  // the detected paths are never editable, they are the evidence.
  const detailsByProject = useMemo(() => {
    const counts = new Map<string, Map<string, number>>()
    for (const s of activity.sessions) {
      if (!s.cwd) continue
      const dirs = counts.get(s.project) ?? new Map<string, number>()
      dirs.set(s.cwd, (dirs.get(s.cwd) ?? 0) + 1)
      counts.set(s.project, dirs)
    }
    const out = new Map<string, DetectedDirsBlock>()
    for (const [project, dirs] of counts) {
      const sorted = [...dirs.entries()].sort((a, b) => b[1] - a[1]).map(([dir]) => dir)
      // Replay the ladder for the busiest directory. `s.project` has already
      // been rewritten to the canonical name, so the raw detected name is
      // recovered the same way the parser produced it in the first place.
      const busiest = sorted[0]
      const raw = autoInferProjectFromPathBlock(busiest) ?? '<unknown>'
      const { source, via } = explainCanonicalProjectBlock(raw, null, busiest, settings)
      out.set(project, { dirs: sorted, source, via })
    }
    return out
  }, [activity.sessions, settings])

  const setColor = (name: string, hex: string | null) => {
    const colors = { ...settings.colors }
    if (hex) colors[name] = hex
    else delete colors[name]
    commit({ ...settings, colors })
  }

  // Adoption: the detected name becomes the key, because that is the address
  // its chains are already filed under (`ai-activity/chains/<key>/`). Choosing
  // anything else here would strand every digest this project already has.
  //
  // Every exit reports *why*, on the row that was clicked. Adoption is one
  // button with no other feedback, so a failure that only writes to a footnote
  // at the end of a hundred-row list is indistinguishable from a dead button —
  // which is exactly how the silent cases below were experienced.
  const adopt = async (canonical: string, dirs: string[]) => {
    setError(null)
    // Whitespace is untidiness, not a rejection: the key is trimmed and adopted,
    // because `sanitizeSegment` derives the chain directory from it and would
    // have dropped the padding anyway.
    const key = canonical.trim()
    const issue = explainProjectKeyIssueBlock(key, definedKeys)
    if (issue) {
      setError({ project: canonical, message: keyIssueMessageBlock(issue, key) })
      return
    }
    setBusy(canonical)
    try {
      const added = await addProjectBlock({
        name: canonical.trim(),
        key,
        roots: dirs.slice(0, ADOPT_MAX_ROOTS),
      })
      if (!added) {
        setError({ project: canonical, message: 'Could not write projects.json — it may be open or unreadable.' })
        return
      }
      // `addProjectBlock` drops a key it cannot accept and still returns the
      // project, so a mismatch here is a project created *without its address*:
      // its chains stay unfiled and the row never flips to "In Projects".
      if (added.key !== key) {
        setError({
          project: canonical,
          message: `Created the project, but "${key}" could not be used as its address — another project already owns it. Merge them in Projects.`,
        })
      }
      await loadProjectRegistryBlock()
    } catch (err) {
      setError({
        project: canonical,
        message: err instanceof Error ? err.message : 'Failed to create the project.',
      })
    } finally {
      setBusy(null)
    }
  }

  const updateRule = (id: string, patch: Partial<AiActivityProjectRule>) => {
    commit({ ...settings, rules: settings.rules.map(r => (r.id === id ? { ...r, ...patch } : r)) })
  }

  const removeRule = (id: string) => {
    commit({ ...settings, rules: settings.rules.filter(r => r.id !== id) })
  }

  // What needs the person: folders they worked in that no project has, busiest first.
  const unclaimed = projects.filter(p => !p.isNoise && !p.isUnknown && !definedKeys.has(p.name.trim()))

  return (
    <>
      {projects.length > 0 && (
        <SettingsGroupBlock heading="Found in your sessions" footnote={unclaimed.length > 0 ? 'Folders you worked in that are not in a project yet.' : undefined}>
          {unclaimed.slice(0, FOUND_ROWS_SHOWN).map((p) => {
            const dirs = detailsByProject.get(p.name)?.dirs ?? []
            const failed = error?.project === p.name ? error.message : null
            return (
              <SettingsRowBlock
                key={p.name}
                inline
                label={projectLabelBlock(p.name)}
                description={failed
                  ? <span className="text-destructive">{failed}</span>
                  : <span className="block break-all">{`${formatTabCountBlock(p.totalChains, 'piece of work', 'pieces of work')}${dirs[0] ? ` in ${dirs[0]}` : ''}`}</span>}
                control={<Button type="button" variant="outline" disabled={busy !== null} onClick={() => { void adopt(p.name, dirs) }}>{busy === p.name ? 'Adding…' : 'Add'}</Button>}
              />
            )
          })}
          <SettingsOpenRowBlock label="See everything found" description="Each project, the folders behind it, and why they were matched" value={String(projects.length)} onOpen={() => setAllOpen(true)} />
        </SettingsGroupBlock>
      )}

      {allOpen && (
        <DialogBlock
          title="Found in your sessions"
          description="Every project the app found, busiest first, with the folders its sessions ran in and what matched them."
          width={640}
          onClose={() => setAllOpen(false)}
          footer={<Button type="button" onClick={() => setAllOpen(false)}>Done</Button>}
        >
          <SettingsGroupBlock>
            {projects.map(p => (
              <ProjectRow
                key={p.name}
                canonical={p.name}
                meta={`${formatTabCountBlock(p.totalChains, 'piece of work', 'pieces of work')} · ${p.totalMsgs} message${p.totalMsgs === 1 ? '' : 's'}${p.isNoise ? ' · noise' : p.isUnknown ? ' · unknown' : ''}`}
                details={detailsByProject.get(p.name) ?? null}
                // Compared trimmed: a stored key never carries padding (the
                // reader empties one that does), so an untidy detected name would
                // otherwise never match the project it was just adopted into, and
                // the button would stay live over a project that already exists.
                isDefined={definedKeys.has(p.name.trim())}
                isBucket={p.isNoise || p.isUnknown}
                hasColorOverride={!!settings.colors[p.name]}
                busy={busy === p.name}
                error={error?.project === p.name ? error.message : null}
                onColor={hex => setColor(p.name, hex)}
                onResetColor={() => setColor(p.name, null)}
                onAdopt={() => void adopt(p.name, detailsByProject.get(p.name)?.dirs ?? [])}
              />
            ))}
          </SettingsGroupBlock>
        </DialogBlock>
      )}

      {/* Legacy rules. Never offered for new use — a rule relabels activity
          views only, while a project also owns its chains and records. Kept
          editable so the ones people already rely on can be seen and undone. */}
      {settings.rules.length > 0 && (
        <SettingsGroupBlock
          heading="Older matching rules"
          description="These win over a project’s folders. A folder on the project does the same job; once it is there, remove the rule."
        >
          {settings.rules.map(rule => (
            <RuleRow
              key={rule.id}
              rule={rule}
              onChange={patch => updateRule(rule.id, patch)}
              onRemove={() => removeRule(rule.id)}
            />
          ))}
        </SettingsGroupBlock>
      )}
    </>
  )
}

interface ProjectRowProps {
  /** The canonical project string — the key its chains are filed under. */
  canonical: string
  meta: string
  details: DetectedDirsBlock | null
  isDefined: boolean
  /** `[noise]` / `<unknown>` buckets are not projects and can't be adopted. */
  isBucket: boolean
  hasColorOverride: boolean
  busy: boolean
  /** Why this row's last adoption attempt failed, shown under the row. */
  error: string | null
  onColor: (hex: string) => void
  onResetColor: () => void
  onAdopt: () => void
}

function ProjectRow({
  canonical,
  meta,
  details,
  isDefined,
  isBucket,
  hasColorOverride,
  busy,
  error,
  onColor,
  onResetColor,
  onAdopt,
}: ProjectRowProps) {
  const [showAll, setShowAll] = useState(false)
  const swatch = strokeToHex(getProjectColor(canonical).stroke)
  const label = projectLabelBlock(canonical)
  const dirs = details?.dirs ?? []
  const visibleDirs = showAll ? dirs : dirs.slice(0, 1)

  return (
    <SettingsRowBlock stacked className="gap-1.5">
      <div className="flex items-center gap-2">
        {isDefined ? (
          <span
            className="h-6 w-6 shrink-0 rounded border border-border/60"
            style={{ background: swatch }}
            aria-hidden
          />
        ) : (
          // Undefined projects have nowhere else to store a color, so the
          // override stays available here.
          <InputBlock
            type="color"
            value={swatch}
            onChange={e => onColor(e.target.value)}
            title="Set color"
            aria-label={`Color for ${label}`}
          />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2">
            <span className="truncate text-reading leading-5 font-medium text-foreground">{label}</span>
            {label !== canonical && (
              <span className="truncate font-mono text-caption text-muted-foreground" title="Filed under">
                {canonical}
              </span>
            )}
          </div>
          <div className="truncate text-label leading-4 text-muted-foreground">{meta}</div>
        </div>
        {/* An override wins over the project's own color, so it must always be
            clearable — otherwise a stale one is invisible and permanent. */}
        {hasColorOverride && (
          <Button variant="outline" size="sm" aria-label={`Reset the color of ${label}`} onClick={onResetColor} title="Use the project's color">
            Reset color
          </Button>
        )}
        {isDefined ? (
          <span className="shrink-0 text-label leading-4 text-muted-foreground">In Projects</span>
        ) : isBucket ? null : (
          <Button variant="outline" size="sm" aria-label={`Add ${label}`} onClick={onAdopt} busy={busy}>
            Add
          </Button>
        )}
      </div>

      {error && (
        <div className="pl-8 text-caption text-destructive">{error}</div>
      )}

      {details && (
        <div className="space-y-0.5 pl-8">
          <div className="text-caption text-muted-foreground">
            {attributionTextBlock(details.source, details.via)}
          </div>
          {visibleDirs.map(dir => (
            <div key={dir} className="truncate font-mono text-caption text-muted-foreground" title={dir}>
              {dir}
            </div>
          ))}
          {dirs.length > 1 && (
            <Button variant="link" size="sm" onClick={() => setShowAll(v => !v)}>
              {showAll ? 'Show less' : `+${dirs.length - 1} more folder${dirs.length === 2 ? '' : 's'}`}
            </Button>
          )}
        </div>
      )}
    </SettingsRowBlock>
  )
}

interface RuleRowProps {
  rule: AiActivityProjectRule
  onChange: (patch: Partial<AiActivityProjectRule>) => void
  onRemove: () => void
}

/** One line of a rule: types like New Note. */
function RuleTextFieldBlock({ value, onChange, placeholder, ariaLabel }: {
  value: string
  onChange: (next: string) => void
  placeholder: string
  ariaLabel: string
}) {
  const editorRef = useRef<InlineEditorBlockHandle | null>(null)
  // As typed. A rule keeps no space at an end and none may be empty, which a name is on its way to another.
  const [typed, setTyped] = useState(value)
  useEffect(() => { preloadInlineEditorBlock() }, [])
  return (
    <div
      onMouseDown={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); editorRef.current?.focus() } }}
      className={cn(FIELD_FRAME_CLASS_BLOCK, 'flex h-8 min-w-0 flex-1 items-center px-2')}
    >
      <InlineEditorBlock
        ref={editorRef}
        className="min-w-0 flex-1 overflow-hidden"
        value={typed}
        onChange={(next) => {
          setTyped(next)
          if (next.trim()) onChange(next)
        }}
        onBlur={() => setTyped(value)}
        placeholder={placeholder}
        ariaLabel={ariaLabel}
        markdown={false}
      />
    </div>
  )
}

function RuleRow({ rule, onChange, onRemove }: RuleRowProps) {
  return (
    <SettingsRowBlock stacked className="flex-row flex-wrap items-center gap-2">
      <InputBlock
        type="checkbox"
        checked={rule.enabled}
        onChange={e => onChange({ enabled: e.target.checked })}
        title={rule.enabled ? 'Enabled' : 'Disabled'}
        aria-label="Rule enabled"
      />
      <NativeSelectBlock
        value={rule.mode}
        onChange={e => onChange({ mode: e.target.value as AiActivityRuleMode })}
        aria-label="How the name matches"
      >
        <option value="exact">name is</option>
        <option value="contains">contains</option>
      </NativeSelectBlock>
      <RuleTextFieldBlock
        value={rule.match}
        onChange={next => onChange({ match: next })}
        placeholder={rule.mode === 'exact' ? 'detected name' : 'name or path fragment'}
        ariaLabel="Match"
      />
      <span className="text-label leading-4 text-muted-foreground">→</span>
      <RuleTextFieldBlock
        value={rule.output}
        onChange={next => onChange({ output: next })}
        placeholder="project name"
        ariaLabel="Project name"
      />
      <Button variant="outline" destructive size="sm" onClick={onRemove}>
        Remove
      </Button>
    </SettingsRowBlock>
  )
}
