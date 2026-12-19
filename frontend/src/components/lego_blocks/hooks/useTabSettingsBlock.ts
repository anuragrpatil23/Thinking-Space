import { useCallback, useMemo, useRef } from 'react'
import { useTabLoadedBlock, type TabLoadStatusBlock } from '@/components/lego_blocks/hooks/useTabLoadedBlock'
import { showTabErrorNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import { loadTabSettingsOrch, saveTabSettingsOrch } from '@/services/orchestrators/tabDataOrch'

/**
 * The tab's own choices (a goal, a unit, which view was open), kept in the
 * vault so they follow the person to every device. Reads like `useState`:
 *
 *   const [settings, setSettings] = useTabSettingsBlock('health', { unit: 'kg', goal: 68 })
 *   setSettings({ goal: 66 })
 *
 * `defaults` must be written outside the component (or memoised).
 */
export function useTabSettingsBlock<S extends Record<string, unknown>>(
  tab: string,
  defaults: S,
): [S, (patch: Partial<S>) => void, TabLoadStatusBlock] {
  const defaultsRef = useRef(defaults)
  const loaded = useTabLoadedBlock(tab, defaultsRef.current, async () => {
    const { settings, unreadable } = await loadTabSettingsOrch(tab, defaultsRef.current)
    return { value: settings, unreadable }
  }, '', 'settings')
  const { setValue, reload } = loaded

  const setSettings = useCallback((patch: Partial<S>) => {
    setValue(current => ({ ...current, ...patch }))
    void saveTabSettingsOrch<S>(tab, patch).catch(async (error) => {
      showTabErrorNoticeBlock('Could not save the setting', error)
      await reload()
    })
  }, [reload, setValue, tab])

  // A kept answer may be from before a setting was added: the defaults fill the gaps.
  const settings = useMemo(() => ({ ...defaultsRef.current, ...loaded.value }), [loaded.value])
  return [settings, setSettings, loaded.status]
}
