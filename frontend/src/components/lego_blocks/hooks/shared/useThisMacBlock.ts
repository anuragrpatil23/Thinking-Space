import { useCallback, useEffect, useState } from 'react'
import { getScheduleBlock, saveScheduleBlock } from '@/services/lego_blocks/integrations/schedulesBlock'
import type { LidAwakeStateBlock } from '@/services/lego_blocks/units/lidAwakeTypesBlock'
import { showTabErrorNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import type { ThisMacStateBlock, ThisMacSwitchBlock } from '@/services/lego_blocks/units/thisMacTypesBlock'
import { thisMacRowsBlock, type ThisMacRowBlock, type ThisMacSwitchIdBlock } from '@/services/lego_blocks/units/thisMacWordsBlock'

export interface UseThisMacBlock {
  /** Null until it is known, and where there is no desktop app. */
  rows: ThisMacRowBlock[] | null
  /** Why there are none on this computer. */
  why: 'not-a-mac' | 'development' | null
  checkedAt: Date | null
  /** The switch or button that is being seen to. */
  busy: string | null
  hasModel: boolean
  change: (id: ThisMacSwitchIdBlock, on: boolean) => Promise<void>
  renewNow: () => Promise<void>
  linkModel: () => Promise<void>
  unlinkModel: () => Promise<void>
}

/** How everything that runs by itself on this Mac stands. Read when it is shown and when the window comes to the front, by no clock. */
export function useThisMacBlock(): UseThisMacBlock {
  const [seen, setSeen] = useState<{ state: ThisMacStateBlock | null; lid: LidAwakeStateBlock | null; at: Date } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const read = useCallback(async () => {
    const api = window.electronAPI
    const [state, lid] = await Promise.all([api?.thisMacRead?.().catch(() => null) ?? null, api?.lidAwakeRead?.().catch(() => null) ?? null])
    setSeen({ state, lid, at: new Date() })
  }, [])
  useEffect(() => {
    void read()
    const onFront = () => { void read() }
    window.addEventListener('focus', onFront)
    return () => window.removeEventListener('focus', onFront)
  }, [read])

  const act = useCallback(async (id: string, title: string, work: () => Promise<unknown> | undefined) => {
    setBusy(id)
    try { await work() } catch (error) { showTabErrorNoticeBlock(title, error) }
    await read()
    setBusy(null)
  }, [read])

  const change = useCallback((id: ThisMacSwitchIdBlock, on: boolean) => act(id, on ? 'Could not switch it on' : 'Could not switch it off', async () => {
    const api = window.electronAPI
    if (id === 'lid') {
      // A no in macOS's window is an answer, not an error
      if (await api?.lidAwakeSet?.(on) === 'failed') throw new Error('macOS did not let it through. An administrator of this Mac has to allow it.')
    } else if (id.startsWith('schedule:')) {
      const spec = await getScheduleBlock(id.slice('schedule:'.length))
      if (!spec) throw new Error('It is not there any more.')
      await saveScheduleBlock({ ...spec, enabled: on })
    } else await api?.thisMacSet?.(id as ThisMacSwitchBlock, on)
  }), [act])

  const state = seen?.state ?? null
  return {
    rows: seen && state?.can ? thisMacRowsBlock(state, seen.lid, seen.at) : null,
    why: state && !state.can ? state.why : null,
    checkedAt: seen?.at ?? null,
    hasModel: Boolean(state?.can && state.model),
    busy, change,
    renewNow: useCallback(() => act('renew-now', 'Could not try now', () => window.electronAPI?.thisMacRenewNow?.()), [act]),
    linkModel: useCallback(() => act('link', 'Could not link the folder', () => window.electronAPI?.thisMacLinkModel?.()), [act]),
    unlinkModel: useCallback(() => act('link', 'Could not unlink the folder', () => window.electronAPI?.thisMacUnlinkModel?.()), [act]),
  }
}
