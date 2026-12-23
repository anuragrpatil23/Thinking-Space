import { useEffect, useState } from 'react'
import { SelectFieldBlock } from '@/components/lego_blocks/units/ui/FieldsBlock'
import { canUseTabMailOrch, listTabMailLabelsOrch, readTabMailStatusOrch } from '@/services/orchestrators/tabMailOrch'

type Labels = { state: 'reading' | 'signed-out' | 'elsewhere' } | { state: 'read'; labels: string[] } | { state: 'failed'; why: string }

const PLACEHOLDER = { reading: 'Reading your labels…', 'signed-out': 'Not signed in', elsewhere: 'Not available on this device', read: 'Choose a label', failed: 'Choose a label' } as const
const HINT = { 'signed-out': 'Sign in to your mail in Settings, Accounts.', elsewhere: 'Mail is reached by the desktop app.' } as const

/**
 * One of the labels the person made in their own mail, picked from a list (folders, on a server
 * that is not Gmail). What was picked before stays shown when the labels cannot be read, or when
 * that label is gone: only the person changes it.
 */
export function TabMailLabelFieldBlock({ tab, value, onChange, label, hint, className }: {
  tab: string
  /** The label's name; '' for none yet. */
  value: string
  onChange: (label: string) => void
  label?: string
  hint?: string
  className?: string
}) {
  const [found, setFound] = useState<Labels>({ state: 'reading' })
  useEffect(() => {
    let live = true
    const read = async (): Promise<Labels> => {
      if (!canUseTabMailOrch()) return { state: 'elsewhere' }
      if (!(await readTabMailStatusOrch(tab)).saved) return { state: 'signed-out' }
      return { state: 'read', labels: await listTabMailLabelsOrch(tab) }
    }
    read()
      .catch((error): Labels => ({ state: 'failed', why: error instanceof Error ? error.message : String(error) }))
      .then((next) => { if (live) setFound(next) })
    return () => { live = false }
  }, [tab])

  const labels = found.state === 'read' ? found.labels : []
  return (
    <SelectFieldBlock
      label={label}
      className={className}
      value={value || null}
      onChange={onChange}
      options={value && !labels.includes(value) ? [value, ...labels] : labels}
      placeholder={found.state === 'read' && labels.length === 0 ? 'No labels yet' : PLACEHOLDER[found.state]}
      disabled={labels.length === 0}
      error={found.state === 'failed' ? `Your labels could not be read. ${found.why}` : undefined}
      hint={found.state === 'signed-out' || found.state === 'elsewhere' ? HINT[found.state] : hint}
    />
  )
}
