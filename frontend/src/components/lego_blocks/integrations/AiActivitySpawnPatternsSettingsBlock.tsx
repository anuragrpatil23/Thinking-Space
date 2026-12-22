// Settings ▸ AI activity ▸ Agent sessions: the phrasings that mark a session as
// launched by another session or a script (so its time is the agents', not
// yours). The `[spawned-by: …]` kickoff tag is always recognised; this list is
// for sessions started before a launcher adopted that tag.

import { useEffect, useRef, useState } from 'react'
import { SettingsGroupBlock, SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { showTabNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import { InlineEditorBlock, preloadInlineEditorBlock, type InlineEditorBlockHandle } from '@/components/lego_blocks/units/ui/InlineEditorBlock'
import {
  readAiActivitySpawnPatternsBlock,
  writeAiActivitySpawnPatternsBlock,
} from '@/services/lego_blocks/units/aiActivitySpawnPatternsBlock'
import { clearAiActivitySnapshot } from '@/services/lego_blocks/integrations/aiActivityCacheBlock'

export default function AiActivitySpawnPatternsSettingsBlock() {
  const [saved, setSaved] = useState(() => readAiActivitySpawnPatternsBlock().join('\n'))
  const [draft, setDraft] = useState(saved)
  const dirty = draft !== saved
  const editorRef = useRef<InlineEditorBlockHandle | null>(null)
  useEffect(() => { preloadInlineEditorBlock() }, [])

  const save = (text: string = draft) => {
    const next = writeAiActivitySpawnPatternsBlock(text.split('\n'))
    // Only files whose verdict flips are re-parsed on the next load; dropping
    // the in-memory snapshot is what makes that load happen now.
    clearAiActivitySnapshot()
    const written = next.join('\n')
    setSaved(written)
    setDraft(written)
  }

  // Saves when you click away, as typing a list line by line would otherwise save half a line.
  const saveOnLeave = () => {
    if (!dirty) return
    const before = saved
    save()
    showTabNoticeBlock({ text: 'Agent sessions saved.', action: { label: 'Undo', run: () => save(before) } })
  }

  return (
    <SettingsGroupBlock
      heading="Agent sessions" scope="everywhere"
      footnote="Saved when you click away."
      description={(
        <>
          A session another session or a script started counts as agents' time, not yours. Launchers should put{' '}
          <code className="text-caption">[spawned-by: &lt;parent&gt; via &lt;script&gt;]</code> on the first line of the
          prompt; that is always recognised. For sessions started before that, list how their first prompt begins — one
          per line, matched from the start, ignoring case.
        </>
      )}
    >
      <SettingsRowBlock stacked className="gap-2">
        <div
          onMouseDown={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); editorRef.current?.focus() } }}
          className="w-full rounded-md border border-border/60 bg-background px-2 py-1.5 font-mono text-label text-foreground focus-within:border-foreground/30"
        >
          <InlineEditorBlock
            ref={editorRef}
            value={draft}
            onChange={setDraft}
            onBlur={saveOnLeave}
            multiline
            submitOn="mod-enter"
            markdown={false}
            placeholder={'Read the brief at\nRead your brief at'}
            ariaLabel="First-prompt beginnings that mark a spawned session"
            style={{ minHeight: `${3 * 1.625}em` }}
          />
        </div>
      </SettingsRowBlock>
    </SettingsGroupBlock>
  )
}
