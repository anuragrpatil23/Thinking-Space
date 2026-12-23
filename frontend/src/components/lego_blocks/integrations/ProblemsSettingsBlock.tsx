import { useEffect, useState } from 'react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { SettingsGroupBlock, SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { SettingsFoldRowBlock } from '@/components/lego_blocks/units/SettingsRowPartsBlock'
import { copyTextToClipboardBlock } from '@/services/lego_blocks/units/clipboardBlock'
import type { ProblemBlock } from '@/services/lego_blocks/units/problemsTypesBlock'
import { showTabErrorNoticeBlock, showTabNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'

const whenOf = ({ kind, at }: ProblemBlock) => new Date(at).toLocaleString(undefined, kind === 'errors' ? { weekday: 'long', day: 'numeric', month: 'long' } : { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' })

async function copy(text: string) {
  try {
    await copyTextToClipboardBlock(text)
    showTabNoticeBlock({ text: 'Report copied.' })
  } catch (error) {
    showTabErrorNoticeBlock('Could not copy', error)
  }
}

/** Settings ▸ About ▸ Problems: what went wrong lately, from the log the desktop app keeps on this Mac. */
export function ProblemsSettingsBlock() {
  const [latest, setLatest] = useState<ProblemBlock[] | null>(null)
  useEffect(() => {
    let isGone = false
    // The debug panel's own question to main; nothing new was opened for this
    window.electronAPI?.debugPerformanceSnapshot?.().then(({ problems }) => { if (!isGone) setLatest(problems ?? null) }, () => undefined)
    return () => { isGone = true }
  }, [])
  if (!latest) return null
  return (
    <SettingsGroupBlock heading="Problems" footnote="Kept on this Mac for 14 days and sent to nobody. Passwords and keys are blanked. The files: Tools menu, Show Error Log in Finder.">
      {latest.length === 0 && <SettingsRowBlock label="Nothing went wrong lately" />}
      {latest.map(problem => (
        <SettingsFoldRowBlock key={problem.name} label={problem.title} description={whenOf(problem)}>
          <div className="space-y-3 px-3.5 py-3">
            <pre className="max-h-80 overflow-auto whitespace-pre-wrap font-mono text-caption leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">{problem.text}</pre>
            <Button type="button" variant="outline" onClick={() => { void copy(problem.text) }}>Copy report</Button>
          </div>
        </SettingsFoldRowBlock>
      ))}
    </SettingsGroupBlock>
  )
}
