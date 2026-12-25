import { useCallback, useEffect, useRef, useState } from 'react'
import type { AiProvider } from '@/services/orchestrators/chatOrch'
import { runAiAssistOrch, type AiAssistAction, type RunAiAssistResult } from '@/services/orchestrators/aiAssistOrch'
import { resolveAiSelectionOrch } from '@/services/orchestrators/aiSettingsOrch'
import { listProviderModelsBlock } from '@/services/lego_blocks/integrations/aiProviderBlock'
import {
  resolveAiThinkingForScopeProviderBlock,
  setSelectedAiProviderForScopeBlock,
  setSelectedAiModelForScopeBlock,
  setSelectedAiThinkingForScopeBlock,
} from '@/services/lego_blocks/integrations/aiSettingsBlock'
import {
  listAiAssistPromptHistoryOrch,
  recordAiAssistPromptHistoryOrch,
  type AiAssistPromptHistoryEntryBlock,
} from '@/services/orchestrators/aiAssistPromptHistoryOrch'
import type { AiSettingsScope } from '@/services/lego_blocks/integrations/aiSettingsBlock'
import { currentLocalModelBlock } from '@/services/lego_blocks/integrations/intelligence/localModelBlock'

export interface AiAssistResultPill {
  tone: 'neutral' | 'success' | 'error'
  text: string
}

export interface AiAssistProviderOption {
  provider: AiProvider
  label: string
  available: boolean
}

export interface AiAssistRuntimeBlockState {
  aiSelectionLoading: boolean
  selectedProvider: AiProvider | null
  selectedModel: string | null
  providerOptions: AiAssistProviderOption[]
  setSelectedProvider: (provider: AiProvider) => void
  selectedModelOptions: string[]
  setSelectedModel: (model: string) => void
  showThinkToggle: boolean
  thinkEnabled: boolean
  setThinkEnabled: (enabled: boolean) => void
  assistRunningAction: AiAssistAction | null
  assistError: string | null
  assistResultPill: AiAssistResultPill | null
  assistSuggestion: RunAiAssistResult | null
  customPromptHistory: AiAssistPromptHistoryEntryBlock[]
  runAssistAction: (action: AiAssistAction, content: string, customPrompt?: string) => Promise<RunAiAssistResult | null>
  applyAssistSuggestion: (onApply: (nextContent: string) => void, overrideContent?: string) => boolean
  dismissAssistSuggestion: () => void
  clearAssistState: () => void
}

export interface UseAiAssistRuntimeBlockOptions {
  scope: AiSettingsScope
  useCase: string
  syncedModelScopes?: AiSettingsScope[]
  syncedProviderScopes?: AiSettingsScope[]
}

function errorMessage(value: unknown, fallback: string): string {
  if (value instanceof Error && value.message) return value.message
  if (typeof value === 'string' && value.trim()) return value
  return fallback
}

/** Offered when the local model that would answer thinks, or may. */
function modelSupportsThinkingToggleBlock(provider: AiProvider | null, model: string | null): boolean {
  return provider === 'opensource-ai' && currentLocalModelBlock(model).profile.hasReasoningMode
}

/** Which provider and model answer for this scope, and whether the model thinks first. */
function useAssistSelection(options: UseAiAssistRuntimeBlockOptions) {
  const [aiSelectionLoading, setAiSelectionLoading] = useState(true)
  const [selectedProvider, setSelectedProvider] = useState<AiProvider | null>(null)
  const [selectedModel, setSelectedModelState] = useState<string | null>(null)
  const [providerOptions, setProviderOptions] = useState<AiAssistProviderOption[]>([])
  const [selectedModelOptions, setSelectedModelOptions] = useState<string[]>([])
  const [thinkEnabled, setThinkEnabledState] = useState(true)

  const syncSelection = useCallback(async () => {
    const selection = await resolveAiSelectionOrch({ scope: options.scope })
    setSelectedProvider(selection?.provider ?? null)
    setSelectedModelState(selection?.model ?? null)
    setProviderOptions(
      selection?.providers.map((provider) => ({
        provider: provider.provider,
        label: provider.label,
        available: provider.available,
      })) ?? [],
    )
    if (selection?.provider) {
      const providerKnownModels = listProviderModelsBlock(selection.provider)
      const providerResolvedModel = selection.providers.find(item => item.provider === selection.provider)?.model?.trim() ?? ''
      const resolvedSelectionModel = selection.model.trim()
      const ordered = [resolvedSelectionModel, providerResolvedModel, ...providerKnownModels]
      const deduped = Array.from(new Set(ordered.filter(model => model.length > 0)))
      setSelectedModelOptions(deduped)
    } else {
      setSelectedModelOptions([])
    }
    const nextThinkEnabled = selection?.provider === 'opensource-ai'
      ? resolveAiThinkingForScopeProviderBlock(options.scope, 'opensource-ai')
      : true
    setThinkEnabledState(nextThinkEnabled)
    return selection
  }, [options.scope])

  useEffect(() => {
    let cancelled = false
    setAiSelectionLoading(true)
    syncSelection()
      .catch(() => {
        if (cancelled) return
        setSelectedProvider(null)
        setSelectedModelState(null)
        setProviderOptions([])
        setSelectedModelOptions([])
      })
      .finally(() => {
        if (!cancelled) setAiSelectionLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [syncSelection])

  const setThinkEnabled = useCallback((enabled: boolean) => {
    setThinkEnabledState(enabled)
    setSelectedAiThinkingForScopeBlock(options.scope, 'opensource-ai', enabled)
  }, [options.scope])

  const setSelectedProviderValue = useCallback((provider: AiProvider) => {
    const scopesToUpdate = Array.from(new Set<AiSettingsScope>([
      options.scope,
      ...(options.syncedProviderScopes ?? []),
    ]))
    for (const scope of scopesToUpdate) {
      setSelectedAiProviderForScopeBlock(scope, provider)
    }
    void syncSelection()
  }, [options.scope, options.syncedProviderScopes, syncSelection])

  const setSelectedModel = useCallback((model: string) => {
    if (!selectedProvider) return
    const normalizedModel = model.trim()
    if (!normalizedModel) return
    const scopesToUpdate = Array.from(new Set<AiSettingsScope>([
      options.scope,
      ...(options.syncedModelScopes ?? []),
    ]))
    for (const scope of scopesToUpdate) {
      setSelectedAiModelForScopeBlock(scope, selectedProvider, normalizedModel)
    }
    setSelectedModelState(normalizedModel)
    setSelectedModelOptions((current) => (
      current.includes(normalizedModel)
        ? current
        : [normalizedModel, ...current]
    ))
  }, [options.scope, options.syncedModelScopes, selectedProvider])

  return {
    aiSelectionLoading,
    selectedProvider,
    selectedModel,
    providerOptions,
    setSelectedProvider: setSelectedProviderValue,
    selectedModelOptions,
    setSelectedModel,
    thinkEnabled,
    setThinkEnabled,
    syncSelection,
  }
}

/** The person's own prompts, newest first; one that cannot be kept does not stop the request. */
function useAssistPromptHistory() {
  const [customPromptHistory, setCustomPromptHistory] = useState<AiAssistPromptHistoryEntryBlock[]>([])

  useEffect(() => {
    let cancelled = false
    listAiAssistPromptHistoryOrch(40)
      .then((entries) => {
        if (!cancelled) setCustomPromptHistory(entries)
      })
      .catch((error) => {
        if (cancelled) return
        console.warn('[useAiAssistRuntimeBlock] Failed to load custom prompt history:', error)
        setCustomPromptHistory([])
      })
    return () => {
      cancelled = true
    }
  }, [])

  const rememberPrompt = useCallback(async (prompt: string) => {
    try {
      const nextPromptHistory = await recordAiAssistPromptHistoryOrch(prompt)
      setCustomPromptHistory(nextPromptHistory.slice(0, 40))
    } catch (historyError) {
      console.warn('[useAiAssistRuntimeBlock] Failed to persist custom prompt history:', historyError)
    }
  }, [])

  return { customPromptHistory, rememberPrompt }
}

export function useAiAssistRuntimeBlock(options: UseAiAssistRuntimeBlockOptions): AiAssistRuntimeBlockState {
  const { syncSelection, ...selection } = useAssistSelection(options)
  const { thinkEnabled } = selection
  const { customPromptHistory, rememberPrompt } = useAssistPromptHistory()
  const [assistRunningAction, setAssistRunningAction] = useState<AiAssistAction | null>(null)
  const [assistError, setAssistError] = useState<string | null>(null)
  const [assistResultPill, setAssistResultPill] = useState<AiAssistResultPill | null>(null)
  const [assistSuggestion, showAssistSuggestion] = useState<RunAiAssistResult | null>(null)
  /** The same, at once: whoever waited for the answer applies that one, not the one there was when they asked. */
  const suggestionRef = useRef<RunAiAssistResult | null>(null)
  const setAssistSuggestion = useCallback((next: RunAiAssistResult | null) => {
    suggestionRef.current = next
    showAssistSuggestion(next)
  }, [])

  const runAssistAction = useCallback(async (action: AiAssistAction, content: string, customPrompt?: string) => {
    if (assistRunningAction) return null
    const refuse = (error: string, pill: string) => {
      setAssistError(error)
      setAssistResultPill({ tone: 'error', text: pill })
      setAssistSuggestion(null)
      return null
    }
    const normalizedCustomPrompt = (customPrompt ?? '').trim()
    if (!content.trim()) {
      return refuse('Add some text before running AI assist.', 'Add some text first')
    }
    if (action === 'custom' && !normalizedCustomPrompt) {
      return refuse('Add a prompt before running AI assist.', 'Prompt is required')
    }

    setAssistRunningAction(action)
    setAssistError(null)
    setAssistResultPill(null)
    setAssistSuggestion(null)

    try {
      if (action === 'custom') {
        await rememberPrompt(normalizedCustomPrompt)
      }
      const selection = await syncSelection()
      if (!selection) {
        throw new Error('No AI provider available. Configure one in AI Settings.')
      }
      const result = await runAiAssistOrch({
        provider: selection.provider,
        model: selection.model,
        scope: options.scope,
        useCase: options.useCase,
        action,
        content,
        customPrompt: normalizedCustomPrompt,
        think: selection.provider === 'opensource-ai' ? thinkEnabled : undefined,
      })
      if (!result.changed) {
        setAssistError(null)
        setAssistResultPill({ tone: 'neutral', text: `No ${action} changes suggested` })
        return null
      }
      setAssistSuggestion(result)
      setAssistResultPill({ tone: 'success', text: `${action} suggestion ready` })
      return result
    } catch (err) {
      const nextError = errorMessage(err, 'AI assist failed')
      setAssistError(nextError)
      setAssistResultPill({ tone: 'error', text: 'AI assist failed' })
      return null
    } finally {
      setAssistRunningAction(null)
    }
  }, [assistRunningAction, options.scope, options.useCase, rememberPrompt, setAssistSuggestion, syncSelection, thinkEnabled])

  const applyAssistSuggestion = useCallback((onApply: (nextContent: string) => void, overrideContent?: string): boolean => {
    const suggestion = suggestionRef.current
    if (!suggestion) return false
    onApply(overrideContent ?? suggestion.suggestedContent)
    setAssistSuggestion(null)
    setAssistError(null)
    setAssistResultPill({ tone: 'success', text: 'Applied inline' })
    return true
  }, [setAssistSuggestion])

  const dismissAssistSuggestion = useCallback(() => {
    setAssistSuggestion(null)
  }, [setAssistSuggestion])

  const clearAssistState = useCallback(() => {
    setAssistError(null)
    setAssistSuggestion(null)
    setAssistRunningAction(null)
    setAssistResultPill(null)
  }, [setAssistSuggestion])

  useEffect(() => {
    if (!assistResultPill) return
    const timeoutId = window.setTimeout(() => {
      setAssistResultPill(null)
    }, 3200)
    return () => {
      window.clearTimeout(timeoutId)
    }
  }, [assistResultPill])

  return {
    ...selection,
    showThinkToggle: modelSupportsThinkingToggleBlock(selection.selectedProvider, selection.selectedModel),
    assistRunningAction,
    assistError,
    assistResultPill,
    assistSuggestion,
    customPromptHistory,
    runAssistAction,
    applyAssistSuggestion,
    dismissAssistSuggestion,
    clearAssistState,
  }
}
