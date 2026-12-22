import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import type { ExplorerFolderColorPreferenceBlock } from '@/services/orchestrators/vaultUiPreferencesOrch'
import { type SettingsTabId } from '@/components/orchestrators/SettingsOrch'
import { useSettingsAutoSaveBlock } from '@/components/lego_blocks/hooks/shared/useSettingsAutoSaveBlock'

function createExplorerColorRuleId(): string {
  return `explorer-color-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

function normalizeExplorerFolderPathInput(value: string): string {
  return value.trim().replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
}

/** Settings ▸ Explorer: the folder colour rules being edited, and saving them. Moved out of SettingsOrch.tsx unchanged (2026-12-18). */
export function useExplorerColorSettingsBlock({
  explorerFolderColorRules,
  onExplorerFolderColorRulesChange,
  setBusyAction,
  setError,
  setMessage,
}: {
  explorerFolderColorRules: ExplorerFolderColorPreferenceBlock[]
  onExplorerFolderColorRulesChange: (nextRules: ExplorerFolderColorPreferenceBlock[]) => Promise<void> | void
  setBusyAction: Dispatch<SetStateAction<SettingsTabId | null>>
  setError: Dispatch<SetStateAction<string | null>>
  setMessage: Dispatch<SetStateAction<string | null>>
}) {
  const [explorerFolderColorRulesDraft, setExplorerFolderColorRulesDraft] = useState<ExplorerFolderColorPreferenceBlock[]>(
    () => explorerFolderColorRules,
  )
  const [explorerRulesDirty, setExplorerRulesDirty] = useState(false)
  // What this page saved last, cleaned. When it comes back as the saved rules, the
  // draft stays as typed: "reading/" saves as "reading", and resetting the draft then
  // would eat the slash before the next folder's name.
  const lastSavedRef = useRef<string | null>(null)
  useEffect(() => {
    const own = lastSavedRef.current !== null && JSON.stringify(explorerFolderColorRules) === lastSavedRef.current
    lastSavedRef.current = null
    if (!own) setExplorerFolderColorRulesDraft(explorerFolderColorRules)
    setExplorerRulesDirty(false)
  }, [explorerFolderColorRules])
  const onAddExplorerColorRule = () => {
    setExplorerFolderColorRulesDraft((prev) => [
      ...prev,
      {
        id: createExplorerColorRuleId(),
        folderPath: '',
        color: '#6aaafa',
        includeDescendants: true,
      },
    ])
    setExplorerRulesDirty(true)
    setMessage(null)
    setError(null)
  }

  const onUpdateExplorerColorRule = (
    ruleId: string,
    patch: Partial<ExplorerFolderColorPreferenceBlock>,
  ) => {
    setExplorerFolderColorRulesDraft((prev) => prev.map((rule) => {
      if (rule.id !== ruleId) return rule
      return { ...rule, ...patch }
    }))
    setExplorerRulesDirty(true)
    setMessage(null)
    setError(null)
  }

  const onRemoveExplorerColorRule = (ruleId: string) => {
    setExplorerFolderColorRulesDraft((prev) => prev.filter((rule) => rule.id !== ruleId))
    setExplorerRulesDirty(true)
    setMessage(null)
    setError(null)
  }

  const onResetExplorerColorRules = () => {
    setExplorerFolderColorRulesDraft(explorerFolderColorRules)
    setExplorerRulesDirty(false)
    setMessage('Explorer color rules reset to saved values.')
    setError(null)
  }

  const onSaveExplorerColorRules = async () => {
    const sanitized = explorerFolderColorRulesDraft
      .map((rule) => ({
        ...rule,
        folderPath: normalizeExplorerFolderPathInput(rule.folderPath),
      }))
      .filter((rule) => rule.folderPath.length > 0)
    setBusyAction('explorer')
    setMessage(null)
    setError(null)
    try {
      lastSavedRef.current = JSON.stringify(sanitized)
      await onExplorerFolderColorRulesChange(sanitized)
      setExplorerRulesDirty(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save explorer settings')
    } finally {
      setBusyAction(null)
    }
  }

  useSettingsAutoSaveBlock({
    draft: explorerFolderColorRulesDraft,
    dirty: explorerRulesDirty,
    // A rule with no folder yet is still being filled in.
    ready: explorerFolderColorRulesDraft.every(rule => normalizeExplorerFolderPathInput(rule.folderPath).length > 0),
    save: onSaveExplorerColorRules,
    restore: (rules) => { setExplorerFolderColorRulesDraft(rules); setExplorerRulesDirty(true) },
    saved: explorerFolderColorRules,
    what: 'Folder colours',
  })
  return { explorerFolderColorRulesDraft, explorerRulesDirty, onAddExplorerColorRule, onUpdateExplorerColorRule, onRemoveExplorerColorRule, onResetExplorerColorRules, onSaveExplorerColorRules }
}
