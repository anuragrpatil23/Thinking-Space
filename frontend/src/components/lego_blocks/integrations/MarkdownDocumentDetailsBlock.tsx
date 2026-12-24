import { appLocaleBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import MarkdownRichEditorBlock from '@/components/lego_blocks/integrations/MarkdownRichEditorLazyBlock'
import { cn } from '@/lib/utils'
import type { MarkdownMeta } from '@/components/lego_blocks/units/MarkdownDocumentContentBlock'
import type { MarkdownDocumentHeaderProps } from './MarkdownDocumentHeaderBlock'

function formatMemorizedTimeRange(startedIso: string, endedIso: string): string {
  const fmt = (iso: string) =>
    new Date(iso).toLocaleTimeString(appLocaleBlock(), { hour: 'numeric', minute: '2-digit' })
  return `${fmt(startedIso)}–${fmt(endedIso)}`
}

/** Under the header, when asked for: counts and dates, when it was memorized, and its properties. */
export default function MarkdownDocumentDetailsBlock({
  frontmatterMeta,
  isEditing,
  isExcalidrawDoc,
  isIosPhone,
  memorizedSessions,
  meta,
  path,
  setDraftFrontmatterYaml,
}: MarkdownDocumentHeaderProps & { meta: MarkdownMeta }) {
  return (
    <div className={cn(
      'space-y-2 border-b border-border/30 bg-muted/30 py-4 text-label leading-4 text-muted-foreground',
      isIosPhone ? 'px-5' : 'px-7',
    )}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span><strong className="text-foreground/70">{meta.lines ?? '…'}</strong> lines</span>
        <span><strong className="text-foreground/70">{meta.words ?? '…'}</strong> words</span>
        <span><strong className="text-foreground/70">{meta.headings ?? '…'}</strong> headings</span>
        <span>{meta.size}</span>
        <span>Created: <strong className="text-foreground/70">{meta.createdAt ?? '—'}</strong></span>
        <span>Updated: <strong className="text-foreground/70">{meta.updatedAt ?? '—'}</strong></span>
      </div>

      {memorizedSessions.length > 0 && (
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <span className="text-label font-medium text-muted-foreground">
            Memorized
          </span>
          <span className="flex flex-wrap gap-x-2 gap-y-1">
            {memorizedSessions.map((session, i) => (
              <strong key={`${session.date}-${session.startedAt ?? i}`} className="text-foreground/70">
                {session.date}
                {session.startedAt && session.endedAt && (
                  <span className="font-normal text-muted-foreground">
                    {' '}
                    {formatMemorizedTimeRange(session.startedAt, session.endedAt)}
                  </span>
                )}
              </strong>
            ))}
          </span>
        </div>
      )}

      {!isExcalidrawDoc && (
        <div className="space-y-1.5 border-t border-border/30 pt-2">
          <div className="text-caption font-medium text-muted-foreground">Properties</div>

          {isEditing ? (
            <div className="space-y-1">
              {/* Edited as raw YAML so the file stays byte-identical (EDITOR contract), but
                  as YAML: highlighted, compact, and as tall as its lines (up to a cap). */}
              <div style={{ height: Math.min(360, Math.max(88, frontmatterMeta.yamlText.split('\n').length * 21 + 16)) }}>
                <MarkdownRichEditorBlock
                  value={frontmatterMeta.yamlText}
                  onChange={setDraftFrontmatterYaml}
                  currentPath={path}
                  languagePath="frontmatter.yaml"
                  enableFormattingToolbar={false}
                  className="h-full w-full"
                  editorClassName="rounded-lg border border-border/50 bg-background text-body"
                  placeholder={'title: My note\ntype: thought\nparent: project-root'}
                  compactMobile={isIosPhone}
                />
              </div>
              {frontmatterMeta.parseError ? (
                <div className="text-caption text-destructive-strong">
                  YAML parse error: {frontmatterMeta.parseError}
                </div>
              ) : !frontmatterMeta.hasFrontmatter && (
                <div className="text-caption text-muted-foreground">Add YAML above to create properties.</div>
              )}
            </div>
          ) : (
            <div className="space-y-1">
              {frontmatterMeta.parseError && (
                <div className="text-caption text-destructive-strong">
                  YAML parse error: {frontmatterMeta.parseError}
                </div>
              )}
              {!frontmatterMeta.hasFrontmatter && (
                <div className="text-caption text-muted-foreground">No YAML frontmatter.</div>
              )}
              {frontmatterMeta.hasFrontmatter && !frontmatterMeta.parseError && frontmatterMeta.entries.length === 0 && (
                <div className="text-caption text-muted-foreground">YAML frontmatter is empty.</div>
              )}
              {frontmatterMeta.entries.length > 0 && (
                <dl className="grid grid-cols-[minmax(7rem,max-content)_1fr] gap-x-4 text-label">
                  {frontmatterMeta.entries.map((entry) => (
                    <div key={entry.key} className="contents [&>*]:border-b-[0.5px] [&>*]:border-border/40 [&>*]:py-1 last:[&>*]:border-b-0">
                      <dt className="text-muted-foreground">{entry.key}</dt>
                      <dd className="break-words text-foreground/90">{entry.value || <span className="text-muted-foreground/60">empty</span>}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
