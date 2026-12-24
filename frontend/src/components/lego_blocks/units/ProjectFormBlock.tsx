import { useEffect, useId, useRef } from 'react'
import { FIELD_FRAME_CLASS_BLOCK, InputBlock, NativeSelectBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'
import { InlineEditorBlock, preloadInlineEditorBlock, type InlineEditorBlockHandle } from '@/components/lego_blocks/units/ui/InlineEditorBlock'
import { cn } from '@/lib/utils'
import { isValidProjectKeyBlock, type ProjectBlock } from '@/services/lego_blocks/units/projectBlock'
import type { ProjectDraftBlock } from '@/services/lego_blocks/units/projectDraftBlock'
import { PROJECT_KINDS_BLOCK, PROJECT_KIND_META_BLOCK, normalizeProjectKindBlock } from '@/services/lego_blocks/units/projectKindBlock'

const FIELD_CLASS = cn(FIELD_FRAME_CLASS_BLOCK, 'h-9 px-2')
const AREA_CLASS = cn(FIELD_FRAME_CLASS_BLOCK, 'px-2 py-2')
const MONO_AREA_CLASS = cn(FIELD_FRAME_CLASS_BLOCK, 'px-2 py-2 font-mono text-label leading-4')
const HINT_CLASS = 'text-caption text-muted-foreground'
const LABEL_CLASS = 'text-caption font-medium text-muted-foreground'

/** A one-line box of this form, with its label when it has one. */
function ProjectTextFieldBlock({ label, value, onChange, placeholder, mono, ariaLabel }: {
  label?: string
  value: string
  onChange: (next: string) => void
  placeholder?: string
  mono?: boolean
  ariaLabel?: string
}) {
  const labelId = useId()
  const editorRef = useRef<InlineEditorBlockHandle | null>(null)
  useEffect(() => { preloadInlineEditorBlock() }, [])
  return (
    <>
      {label && (
        <label id={labelId} onClick={() => editorRef.current?.focus()} className={LABEL_CLASS}>{label}</label>
      )}
      <div
        onMouseDown={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); editorRef.current?.focus() } }}
        className={cn(FIELD_CLASS, 'flex items-center', mono && 'font-mono text-label leading-4')}
      >
        <InlineEditorBlock
          ref={editorRef}
          className="min-w-0 flex-1 overflow-hidden"
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          markdown={false}
          ariaLabel={label ? undefined : ariaLabel}
          ariaLabelledBy={label ? labelId : undefined}
        />
      </div>
    </>
  )
}

/** A multi-line box of this form: Enter is a new line, as in the textarea it
 *  replaced. `mono` for lists of folders or names (no markdown dimming). */
function ProjectTextAreaBlock({ label, value, onChange, placeholder, rows, mono, ariaLabel }: {
  label?: string
  value: string
  onChange: (next: string) => void
  placeholder?: string
  rows: number
  mono?: boolean
  ariaLabel?: string
}) {
  const labelId = useId()
  const editorRef = useRef<InlineEditorBlockHandle | null>(null)
  useEffect(() => { preloadInlineEditorBlock() }, [])
  return (
    <>
      {label && (
        <label id={labelId} onClick={() => editorRef.current?.focus()} className={LABEL_CLASS}>{label}</label>
      )}
      <div
        onMouseDown={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); editorRef.current?.focus() } }}
        className={mono ? MONO_AREA_CLASS : AREA_CLASS}
      >
        <InlineEditorBlock
          ref={editorRef}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          multiline
          submitOn="mod-enter"
          markdown={!mono}
          ariaLabel={label ? undefined : ariaLabel}
          ariaLabelledBy={label ? labelId : undefined}
          style={{ minHeight: `${rows * 1.625}em` }}
        />
      </div>
    </>
  )
}

interface ProjectFieldsProps {
  project: ProjectBlock
  draft: ProjectDraftBlock
  onChange: (patch: Partial<ProjectDraftBlock>) => void
}

/** How a project is filed: its kind of work, the heading it stands under, its colour, and the id its records keep. */
function ProjectFilingFieldsBlock({ project, draft, onChange }: ProjectFieldsProps) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <div className="space-y-1">
        <label className={LABEL_CLASS}>Kind of work</label>
        <NativeSelectBlock
          controlSize="lg"
          value={draft.kind}
          onChange={e =>
            onChange({
              kind: normalizeProjectKindBlock(e.target.value),
            })
          }
          aria-label={`Kind of work for ${project.name}`}
          className="w-full"
        >
          <option value="">Not chosen</option>
          {PROJECT_KINDS_BLOCK.map(kind => (
            <option key={kind} value={kind}>
              {PROJECT_KIND_META_BLOCK[kind].label}
            </option>
          ))}
        </NativeSelectBlock>
        <p className={HINT_CLASS}>
          {draft.kind
            ? PROJECT_KIND_META_BLOCK[draft.kind].hint
            : 'Colours its days when Activity shows the kind of work.'}
        </p>
      </div>
      <div className="space-y-1">
        <ProjectTextFieldBlock
          label="Group"
          value={draft.group}
          onChange={next => onChange({ group: next })}
          placeholder="Optional heading"
        />
      </div>
      <div className="space-y-1">
        <label className={LABEL_CLASS}>Colour</label>
        <div className="flex items-center gap-2">
          <InputBlock
            type="color"
            value={/^#[0-9a-fA-F]{6}$/.test(draft.color) ? draft.color : '#888888'}
            onChange={e => onChange({ color: e.target.value })}
            aria-label={`Color for ${project.name}`}
          />
          <ProjectTextFieldBlock
            value={draft.color}
            onChange={next => onChange({ color: next })}
            placeholder="auto"
            mono
            ariaLabel={`Color value for ${project.name}`}
          />
        </div>
        <p className={HINT_CLASS}>Empty picks one.</p>
      </div>
      <div className="space-y-1">
        <label className={LABEL_CLASS}>Id</label>
        {project.key ? (
          <p className="flex h-9 items-center rounded-control bg-muted/60 px-2 font-mono text-label text-muted-foreground">
            {project.key}
          </p>
        ) : (
          <ProjectTextFieldBlock
            value={draft.key}
            onChange={next => onChange({ key: next })}
            placeholder="Garden"
            mono
            ariaLabel="Id"
          />
        )}
        <p className={HINT_CLASS}>
          {project.key
            ? 'Fixed: its records are filed under this name.'
            : 'Its records are filed under this name. Set once, then fixed.'}
        </p>
        {!project.key && draft.key.trim() !== '' && !isValidProjectKeyBlock(draft.key.trim()) && (
          <p className="text-caption text-destructive">No slashes, and no leading or trailing spaces.</p>
        )}
      </div>
    </div>
  )
}

/** Everything there is to say about one project. */
export default function ProjectFormBlock({ project, draft, onChange, error }: ProjectFieldsProps & { error: string | null }) {
  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <ProjectTextFieldBlock
          label="Name"
          value={draft.name}
          onChange={next => onChange({ name: next })}
          placeholder="Project name"
        />
      </div>
      <div className="space-y-1">
        <ProjectTextAreaBlock
          label="Mission"
          value={draft.mission}
          onChange={next => onChange({ mission: next })}
          placeholder="What it is for, in a line or two."
          rows={2}
        />
      </div>
      <div className="space-y-1">
        <ProjectTextAreaBlock
          label="Description"
          value={draft.description}
          onChange={next => onChange({ description: next })}
          placeholder="What it covers, and what someone (or an agent) should know before working in it."
          rows={3}
        />
      </div>
      <div className="space-y-1">
        <ProjectTextAreaBlock
          label="Folders"
          value={draft.rootsText}
          onChange={next => onChange({ rootsText: next })}
          placeholder={'projects/garden\n/Users/you/code/some-repo'}
          rows={3} mono
        />
        <p className={HINT_CLASS}>
          One per line. A session that worked in one of these belongs to this project. For a folder
          outside your Thinking Space, write its whole path.
        </p>
      </div>
      <div className="space-y-1">
        <ProjectTextAreaBlock
          label="Also known as"
          value={draft.aliasesText}
          onChange={next => onChange({ aliasesText: next })}
          placeholder={'Thinking-Space\nfrontend'}
          rows={2} mono
        />
        <p className={HINT_CLASS}>
          One per line. Only for sessions that no folder above can match.
        </p>
      </div>
      <ProjectFilingFieldsBlock project={project} draft={draft} onChange={onChange} />
      {error && <p className="text-label text-destructive">{error}</p>}
    </div>
  )
}
