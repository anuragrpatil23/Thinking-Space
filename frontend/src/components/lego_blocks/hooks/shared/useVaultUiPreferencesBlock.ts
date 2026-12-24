import { useCallback, useEffect, useMemo, useState, type Dispatch, type SetStateAction } from 'react'
import { useSelectionColorBlock } from '@/components/lego_blocks/hooks/shared/useSelectionColorBlock'
import { tellFailureBlock } from '@/services/lego_blocks/units/debugLogBlock'
import { type SchedulerSettingsBlock, ScheduledTaskBlock } from '@/services/orchestrators/schedulerSettingsOrch'
import { sanitizeSchedulerSettingsBlock, writeSchedulerSettingsBlock } from '@/services/lego_blocks/integrations/schedulerSettingsBlock'
import { adoptFileActivityIgnoredPathsOrch } from '@/services/orchestrators/fileActivityOrch'
import { VAULT_UI_PREFERENCES_CHANGED_EVENT_ORCH, setExplorerFolderColorPreferencesOrch, setFileActivityIgnoredPathsOrch, ExplorerFolderColorPreferenceBlock, readVaultUiPreferencesOrch, setExplorerIconStylePreferenceOrch, setExplorerSelectedColorPreferenceOrch, DEFAULT_EXPLORER_SELECTED_COLOR_BLOCK, ExplorerIconStyleBlock } from '@/services/orchestrators/vaultUiPreferencesOrch'
import { showSelectionStyleBlock } from '@/services/lego_blocks/units/selectionStyleBlock'
import { projectFolderColorRulesBlock } from '@/components/lego_blocks/units/explorerProjectFolderColorsBlock'
import { useProjectsBlock } from '@/components/lego_blocks/hooks/shared/useProjectsBlock'
import { PERSONAL_TABS_BLOCK } from '@/components/lego_blocks/units/personalTabsBlock'
import { loadPersonalTabNamesOrch } from '@/services/orchestrators/personalTabNamesOrch'
import { buildExplorerFolderColorCssBlock } from '@/components/lego_blocks/units/appShellPartsBlock'

/**
 * The vault's UI preferences as the shell keeps them, moved out of App.tsx unchanged (2026-12-18):
 * the explorer's icon style, folder colours (with each project's colour) and selected colour,
 * read when the vault opens, written when Settings changes them.
 */
export function useVaultUiPreferencesBlock({
  needsVaultSetup,
  setSchedulerSettings,
}: {
  needsVaultSetup: boolean
  setSchedulerSettings: Dispatch<SetStateAction<SchedulerSettingsBlock>>
}) {
  const [explorerIconStyle, setExplorerIconStyle] = useState<ExplorerIconStyleBlock>('outline')
  const [explorerFolderColorRules, setExplorerFolderColorRules] = useState<ExplorerFolderColorPreferenceBlock[]>([])
  const [explorerSelectedColor, setExplorerSelectedColor] = useState<string>(DEFAULT_EXPLORER_SELECTED_COLOR_BLOCK)
  // A project's own folder wears the project's colour, and that wins over the
  // folder rules from Settings (it comes later in the sheet, same specificity).
  const { projects } = useProjectsBlock()
  const explorerFolderColorCss = useMemo(
    () => [
      buildExplorerFolderColorCssBlock(explorerFolderColorRules),
      buildExplorerFolderColorCssBlock(projectFolderColorRulesBlock(projects, false)),
      buildExplorerFolderColorCssBlock(projectFolderColorRulesBlock(projects, true), '.dark '),
    ].filter(Boolean).join('\n'),
    [explorerFolderColorRules, projects],
  )
  const selectionColor = useSelectionColorBlock(explorerSelectedColor)
  // Drive the explorer selected-row highlight via a root CSS var so it applies
  // across every shell surface (including the native iPhone frame) and updates
  // live when the color is changed in Settings.
  useEffect(() => {
    document.documentElement.style.setProperty('--ltm-explorer-selected-color', selectionColor)
  }, [selectionColor])
  const handleExplorerIconStyleChange = useCallback((nextStyle: ExplorerIconStyleBlock) => {
    setExplorerIconStyle(nextStyle)
    void setExplorerIconStylePreferenceOrch(nextStyle).catch((error) => {
      tellFailureBlock('The icon style of your files could not be saved. It may be back to the old choice after a restart.', error, 'Settings')
    })
  }, [])

  const handleExplorerSelectedColorChange = useCallback((nextColor: string) => {
    const normalized = nextColor.trim() || DEFAULT_EXPLORER_SELECTED_COLOR_BLOCK
    setExplorerSelectedColor(normalized)
    void setExplorerSelectedColorPreferenceOrch(normalized).catch((error) => {
      tellFailureBlock('The selection colour could not be saved. It may be back to the old choice after a restart.', error, 'Settings')
    })
  }, [])

  const handleExplorerFolderColorRulesChange = useCallback(async (
    nextRules: ExplorerFolderColorPreferenceBlock[],
  ) => {
    setExplorerFolderColorRules(nextRules)
    try {
      await setExplorerFolderColorPreferencesOrch(nextRules)
    } catch (error) {
      tellFailureBlock('The folder colors could not be saved. They may be back to the old ones after a restart.', error, 'Settings')
      throw error
    }
  }, [])

  useEffect(() => {
    if (needsVaultSetup) return
    let cancelled = false
    const load = () => {
      void loadPersonalTabNamesOrch(PERSONAL_TABS_BLOCK)
      void readVaultUiPreferencesOrch()
        .then((preferences) => {
          if (cancelled) return
          setExplorerIconStyle(preferences.explorerIconStyle)
          setExplorerFolderColorRules(preferences.explorerFolderColorRules)
          setExplorerSelectedColor(preferences.explorerSelectedColor)
          showSelectionStyleBlock(preferences.selectionStyle)
          // Sync scheduler tasks from vault (overrides localStorage)
          if (preferences.schedulerTasks.length > 0) {
            const vaultSchedulerSettings = sanitizeSchedulerSettingsBlock({
              tasks: preferences.schedulerTasks as unknown as ScheduledTaskBlock[],
            })
            setSchedulerSettings(vaultSchedulerSettings)
            writeSchedulerSettingsBlock(vaultSchedulerSettings)
          }
          // Sync file activity ignored paths from vault, or to it the first time
          const onlyHere = adoptFileActivityIgnoredPathsOrch(preferences.fileActivityIgnoredPaths)
          if (onlyHere) void setFileActivityIgnoredPathsOrch(onlyHere).catch(error => console.warn('[App] Failed to save the files left out:', error))
        })
        .catch((error) => {
          if (!cancelled) {
            console.warn('[App] Failed to load vault UI preferences:', error)
          }
        })
    }
    load()
    // An agent or another device changed the file: a page that kept the old lists would save them back.
    window.addEventListener(VAULT_UI_PREFERENCES_CHANGED_EVENT_ORCH, load)
    return () => {
      cancelled = true
      window.removeEventListener(VAULT_UI_PREFERENCES_CHANGED_EVENT_ORCH, load)
    }
  }, [needsVaultSetup, setSchedulerSettings])

  return { explorerIconStyle, explorerFolderColorRules, explorerSelectedColor, explorerFolderColorCss, handleExplorerIconStyleChange, handleExplorerSelectedColorChange, handleExplorerFolderColorRulesChange }
}
