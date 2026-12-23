import { timeAgoBlock } from '@/services/lego_blocks/units/timeAgoBlock'
import { useState, type ReactNode } from 'react'
import { AlertTriangle, Check, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { DialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'
import { PasswordInputBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'
import { ConnectionMarkBlock, type ConnectionMarkIdBlock } from '@/components/lego_blocks/units/ConnectionMarkBlock'
import { ConnectionStatusBlock, type ConnectionStatusBlock as Status } from '@/components/lego_blocks/units/ConnectionRowBlock'
import { showTabNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import { forgetConnectionTestedBlock, noteConnectionTestedBlock, readConnectionTestedAtBlock } from '@/services/lego_blocks/units/connectionTestedAtBlock'

// A connection's sheet in Settings ▸ Accounts: everything you can do to one key.
// Six states: empty, typing (Paste and Show in the field, a check of its shape),
// testing (Save sends one small request before keeping it), saved (only the key's
// last characters ever come back), wrong (the service's reason, and what to do), and
// removing (asked once, here and nowhere else).
//
// The key passes from the field to `saveAndTest` and is not kept by this sheet.

export interface KeyTestResultBlock {
  ok: boolean
  /** What went wrong, in the service's words where it gave any, and what to do. */
  message?: string
}

export function ConnectionKeySheetBlock({
  mark,
  name,
  status,
  savedHint,
  facts = [],
  keyLabel = 'API key',
  placeholder,
  whereToGet,
  shapeCheck,
  keyOptional = false,
  extraFields,
  saveAndTest,
  test,
  remove,
  removeWarning,
  savedNotice,
  keptWhere,
  keptHow = '',
  testedId,
  onClose,
}: {
  mark: ConnectionMarkIdBlock
  name: string
  status: Status
  /** The saved key's last characters ("7Qa2"), or null when none is saved. */
  savedHint: string | null
  /** More lines for the saved state: [label, value]. */
  facts?: Array<[string, ReactNode]>
  keyLabel?: string
  placeholder: string
  /** Where to make one: shown while the field is empty. */
  whereToGet: ReactNode
  /** A quick look at the key's shape while typing; never sent anywhere. */
  shapeCheck?: (key: string) => { ok: boolean; text: string } | null
  /** Saving with no key is fine (a local server that needs none). */
  keyOptional?: boolean
  /** Other fields of the connection (an address, a model), above the key. */
  extraFields?: ReactNode
  /** Saves the key and sends one small request with it. On a refusal it puts back what was saved before. */
  saveAndTest: (key: string) => Promise<KeyTestResultBlock>
  /** Sends one small request with what is saved. */
  test?: () => Promise<KeyTestResultBlock>
  remove?: () => Promise<void>
  /** What stops working: "Anything set to use OpenAI stops until you add a key again." */
  removeWarning: string
  /** "OpenAI key saved." */
  savedNotice: string
  /** Where the key is kept, as in "Kept on this Mac": "this Mac", "this iPhone". */
  keptWhere: string
  /** How it is protected there, as in "Kept on this Mac only, locked by its Keychain" (keptHowBlock). */
  keptHow?: string
  /** Remember when this connection last answered, on this device only ("Last tested 5 minutes ago"). */
  testedId?: string
  onClose: () => void
}) {
  const saved = savedHint !== null
  const [mode, setMode] = useState<'view' | 'edit' | 'removing'>(saved ? 'view' : 'edit')
  const [key, setKey] = useState('')
  const [working, setWorking] = useState<'testing' | 'removing' | null>(null)
  const [wrong, setWrong] = useState<string | null>(null)
  const [tested, setTested] = useState<KeyTestResultBlock | null>(null)
  const shape = key.trim() && shapeCheck ? shapeCheck(key.trim()) : null
  const canSave = (keyOptional || key.trim().length > 0) && working === null

  const onSave = async () => {
    if (!canSave) return
    setWorking('testing')
    setWrong(null)
    const result = await saveAndTest(key.trim()).catch((err: unknown) => ({ ok: false, message: err instanceof Error ? err.message : 'That did not work.' }))
    setWorking(null)
    if (!result.ok) {
      setWrong(result.message ?? `${name} did not accept this key.`)
      return
    }
    if (testedId) noteConnectionTestedBlock(testedId)
    setKey('')
    showTabNoticeBlock({ text: savedNotice })
    onClose()
  }
  const onTest = async () => {
    if (!test) return
    setWorking('testing')
    setTested(null)
    const result = await test().catch((err: unknown) => ({ ok: false, message: err instanceof Error ? err.message : 'No answer.' }))
    if (result.ok && testedId) noteConnectionTestedBlock(testedId)
    setTested(result)
    setWorking(null)
  }
  const onRemove = async () => {
    if (!remove) return
    setWorking('removing')
    try {
      await remove()
    } catch (err) {
      setTested({ ok: false, message: `Not removed: ${err instanceof Error ? err.message : 'that did not work.'}` })
      return
    } finally {
      setWorking(null)
    }
    if (testedId) forgetConnectionTestedBlock(testedId)
    showTabNoticeBlock({ text: `${name} removed.` })
    onClose()
  }

  const shownStatus: Status = wrong ? 'refused' : status
  const testedAt = testedId && saved ? readConnectionTestedAtBlock(testedId) : null
  const header = (
    <span className="flex items-center gap-3">
      <ConnectionMarkBlock id={mark} size={40} />
      <ConnectionStatusBlock status={shownStatus} />
    </span>
  )
  const factRow = (label: string, value: ReactNode) => (
    <div key={label} className="flex items-center justify-between gap-4 px-3 py-2 text-body">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right text-foreground">{value}</span>
    </div>
  )

  if (mode === 'edit') {
    return (
      <DialogBlock
        title={name}
        description={header}
        onClose={onClose}
        busy={working !== null}
        onSubmit={() => { void onSave() }}
        footer={(
          <>
            <Button type="button" size="sm" variant="outline" disabled={working !== null} onClick={saved ? () => { setMode('view'); setKey(''); setWrong(null) } : onClose}>Cancel</Button>
            <Button type="submit" size="sm" disabled={!canSave}>{wrong ? 'Try again' : 'Save'}</Button>
          </>
        )}
      >
        {extraFields}
        <div className="flex flex-col gap-1.5">
          <label className="text-label font-medium text-muted-foreground" htmlFor="ltm-connection-key">{keyLabel}{keyOptional ? ' (if it needs one)' : ''}</label>
          <PasswordInputBlock
            id="ltm-connection-key"
            value={key}
            autoFocus
            placeholder={saved ? `Paste a new key to replace …${savedHint}` : placeholder}
            onChange={(event) => { setKey(event.target.value); setWrong(null) }}
            onPasteText={(text) => { setKey(text); setWrong(null) }}
            revealLabel="Show key"
            aria-invalid={wrong ? true : undefined}
            disabled={working !== null}
          />
          <div aria-live="polite" className="min-h-[1.25rem] text-label leading-snug">
            {working === 'testing' && (
              <span className="flex items-center gap-1.5 text-muted-foreground"><Loader2 className="h-3.5 w-3.5 animate-spin" />Testing with {name}…</span>
            )}
            {!working && wrong && (
              <span className="flex items-start gap-1.5 text-destructive"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />{wrong}</span>
            )}
            {!working && !wrong && shape && (
              <span className={cn('flex items-center gap-1.5', shape.ok ? 'text-success-strong' : 'text-muted-foreground')}>
                {shape.ok && <Check className="h-3.5 w-3.5" />}{shape.text}
              </span>
            )}
            {!working && !wrong && !shape && !key && <span className="text-muted-foreground">{whereToGet}</span>}
          </div>
        </div>
        <p className="text-label text-muted-foreground">Kept on {keptWhere} only{keptHow && `, ${keptHow}`}, never in your Thinking Space folder.</p>
      </DialogBlock>
    )
  }

  return (
    <DialogBlock
      title={name}
      description={header}
      onClose={onClose}
      busy={working !== null}
      footer={mode === 'removing'
        ? (
          <>
            <Button type="button" size="sm" variant="outline" disabled={working !== null} onClick={() => setMode('view')}>Cancel</Button>
            <Button type="button" size="sm" className="bg-destructive-solid text-white hover:opacity-90" disabled={working !== null} onClick={() => { void onRemove() }}>
              {working === 'removing' ? 'Removing…' : 'Remove key'}
            </Button>
          </>
        )
        : (
          <>
            {remove && <Button type="button" size="sm" variant="ghost" className="mr-auto text-destructive hover:text-destructive" onClick={() => setMode('removing')}>Remove key…</Button>}
            {test && <Button type="button" size="sm" variant="outline" disabled={working !== null} onClick={() => { void onTest() }}>{working === 'testing' ? 'Testing…' : 'Test'}</Button>}
            <Button type="button" size="sm" variant="outline" onClick={() => { setMode('edit'); setTested(null) }}>Replace</Button>
            <Button type="button" size="sm" onClick={onClose}>Done</Button>
          </>
        )}
    >
      <div className="divide-y divide-border/60 overflow-hidden rounded-panel border border-border/60">
        {factRow(keyLabel, savedHint ? <span className="font-mono">…{savedHint}</span> : 'None')}
        {facts.map(([label, value]) => factRow(label, value))}
        {testedAt !== null && factRow('Last tested', timeAgoBlock(testedAt))}
        {factRow('Kept', `On ${keptWhere} only${keptHow && `, ${keptHow}`}`)}
      </div>
      {tested && (
        <p className={cn('flex items-start gap-1.5 text-label', tested.ok ? 'text-success-strong' : 'text-destructive')}>
          {tested.ok ? <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" /> : <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />}
          {tested.ok ? `${name} answered.` : tested.message}
        </p>
      )}
      {mode === 'removing' && (
        <div className="rounded-panel bg-muted/60 px-3.5 py-3">
          <p className="text-body font-semibold text-foreground">Remove the {name} key from {keptWhere}?</p>
          <p className="mt-0.5 text-label text-muted-foreground">{removeWarning}</p>
        </div>
      )}
    </DialogBlock>
  )
}
