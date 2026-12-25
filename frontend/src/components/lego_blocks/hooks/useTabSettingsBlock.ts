import { useCallback, useMemo, useRef } from 'react'
import { useTabLoadedBlock, type TabLoadStatusBlock } from '@/components/lego_blocks/hooks/useTabLoadedBlock'
import { showTabErrorNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import { loadTabSettingsOrch, saveTabSettingsOrch, type TabSettingsPatchBlock } from '@/services/orchestrators/tabDataOrch'

/**
 * The tab's own choices (a goal, a unit, which view was open), kept in the
 * vault so they follow the person to every device. Reads like `useState`:
 *
 *   const [settings, setSettings] = useTabSettingsBlock('health', { unit: 'kg', goal: 68 })
 *   setSettings({ goal: 66 })
 *   setSettings(now => ({ hidden: { ...now.hidden, [id]: true } }))
 *
 * A choice that is itself a list or a map is changed the second way: what this device shows can be older
 * than the vault, and the whole list would take the place of what was added elsewhere. The function is
 * asked for the page and again for the file, so it only works out its answer.
 *
 * `defaults` must be written outside the component (or memoised).
 */
export function useTabSettingsBlock<S extends object>(
  tab: string,
  defaults: S,
): [S, (patch: TabSettingsPatchBlock<S>) => void, TabLoadStatusBlock] {
  const defaultsRef = useRef(defaults)
  const loaded = useTabLoadedBlock(tab, defaultsRef.current, async () => {
    const { settings, unreadable } = await loadTabSettingsOrch(tab, defaultsRef.current)
    return { value: settings, unreadable }
  }, '', 'settings')
  const { setValue, showWhile, reload } = loaded

  const setSettings = useCallback((patch: TabSettingsPatchBlock<S>) => {
    const write = () => saveTabSettingsOrch<S>(tab, patch, defaultsRef.current)
    // A function may add to what is there, so it is shown once; the file asks it for itself.
    if (typeof patch === 'function') setValue(current => ({ ...current, ...patch({ ...defaultsRef.current, ...current }) }))
    void (typeof patch === 'function' ? write() : showWhile(current => ({ ...current, ...patch }), write)).catch(async (error) => {
      showTabErrorNoticeBlock('Could not save the setting', error)
      await reload()
    })
  }, [reload, setValue, showWhile, tab])

  // A kept answer may be from before a setting was added: the defaults fill the gaps.
  const settings = useMemo(() => ({ ...defaultsRef.current, ...loaded.value }), [loaded.value])
  return [settings, setSettings, loaded.status]
}
