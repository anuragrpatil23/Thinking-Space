// The properties (YAML) at the top of an open note: read for the header, and
// changed in the draft. Nothing here writes the file.

import { useCallback, useMemo, type Dispatch, type SetStateAction } from 'react'

import { buildFrontmatterMetaState, frontmatterBlockToYamlText, frontmatterObjectToBlock, frontmatterSourceBlock, parseFrontmatterObject, yamlTextToFrontmatterBlock } from '@/services/lego_blocks/units/frontmatterTextBlock'
import { restoreLineEndingsBlock, editorLineEndingsBlock } from '@/services/lego_blocks/units/lineEndingsBlock'
import { changedPropertiesTextBlock } from '@/services/lego_blocks/units/noteRewriteBlock'
import { splitNoteContentExactBlock } from '@/services/lego_blocks/units/noteComposerBlock'
import { readMemorizedSessions } from '@/services/lego_blocks/units/memorizedSessionsBlock'
import type { StewardMetadataSuggestion } from '@/services/orchestrators/stewardMetadataOrch'

/** The note with other properties. Every line that stays keeps its line end, as a Windows file has them. */
function withFrontmatter(current: string, frontmatter: string): string {
  const { body } = splitNoteContentExactBlock(current)
  return restoreLineEndingsBlock(current, editorLineEndingsBlock(`${frontmatter}${body}`))
}

/** The note with an accepted suggestion in its properties; its body stays as it is. */
function withStewardSuggestion(current: string, suggestion: StewardMetadataSuggestion): string {
  const { frontmatter } = splitNoteContentExactBlock(current)
  const before = parseFrontmatterObject(frontmatter)
  const next = { ...before }
  const now = new Date().toISOString()
  const summary = suggestion.summary.trim()
  const suggestionParent = suggestion.suggestedIdeaKey || suggestion.suggestedEpicKey
  const tags = suggestion.tags.map(tag => tag.trim()).filter(Boolean)

  next.tags = tags
  next.ai_summary = summary
  next.ai_generated = true
  next.last_ai_update = now
  next.updated_at = now
  const existingDescription = typeof next.description === 'string' ? next.description.trim() : ''
  if (!existingDescription && summary) next.description = summary

  const rawAiSuggestions = next.ai_suggestions
  const aiSuggestions = (
    rawAiSuggestions && typeof rawAiSuggestions === 'object' && !Array.isArray(rawAiSuggestions)
      ? { ...(rawAiSuggestions as Record<string, unknown>) }
      : {}
  )
  const related = Array.isArray(aiSuggestions.related)
    ? [...aiSuggestions.related]
    : []
  const relatedMap = new Map<string, { key: string; reason: string; score: number }>()
  for (const entry of related) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue
    const key = typeof (entry as Record<string, unknown>).key === 'string'
      ? String((entry as Record<string, unknown>).key).trim()
      : ''
    if (!key) continue
    const reason = typeof (entry as Record<string, unknown>).reason === 'string'
      ? String((entry as Record<string, unknown>).reason)
      : 'Suggested related context'
    const scoreRaw = (entry as Record<string, unknown>).score
    const score = typeof scoreRaw === 'number' ? scoreRaw : 0.5
    relatedMap.set(key, { key, reason, score })
  }
  if (suggestion.suggestedEpicKey) {
    relatedMap.set(suggestion.suggestedEpicKey, {
      key: suggestion.suggestedEpicKey,
      reason: 'Suggested epic context',
      score: 0.6,
    })
  }
  if (suggestion.suggestedIdeaKey) {
    relatedMap.set(suggestion.suggestedIdeaKey, {
      key: suggestion.suggestedIdeaKey,
      reason: 'Suggested idea context',
      score: 0.8,
    })
  }

  aiSuggestions.related = [...relatedMap.values()]
  if (suggestionParent) {
    aiSuggestions.suggested_move = { parent: suggestionParent }
  } else {
    delete aiSuggestions.suggested_move
  }
  next.ai_suggestions = aiSuggestions

  const kept = changedPropertiesTextBlock(frontmatterBlockToYamlText(frontmatter), before, next)
  return withFrontmatter(current, kept === null ? frontmatterObjectToBlock(next) : yamlTextToFrontmatterBlock(kept))
}

export function useDocumentPropertiesBlock({ content, draft, isEditing, setDraft }: {
  content: string | null
  draft: string
  isEditing: boolean
  setDraft: Dispatch<SetStateAction<string>>
}) {
  const { frontmatter: draftFrontmatter, body: displayDraft } = useMemo(
    // Not `splitFrontmatter`, which turns every `\r\n`: these two are put together again and saved.
    () => splitNoteContentExactBlock(draft),
    [draft],
  )
  // Both of these parse YAML, and `draft` changes on every keystroke: keyed on
  // the properties alone, typing in the body runs neither.
  const propertiesText = isEditing ? draft : (content ?? '')
  const frontmatterMetaSource = useMemo(() => frontmatterSourceBlock(propertiesText), [propertiesText])
  const frontmatterMeta = useMemo(
    () => buildFrontmatterMetaState(frontmatterMetaSource),
    [frontmatterMetaSource],
  )
  const memorizedSessions = useMemo(
    () => readMemorizedSessions(frontmatterMetaSource),
    [frontmatterMetaSource],
  )
  const setDraftFrontmatterYaml = useCallback((nextYamlText: string) => {
    setDraft(current => withFrontmatter(current, yamlTextToFrontmatterBlock(nextYamlText)))
  }, [setDraft])

  const handleApplyStewardSuggestion = useCallback(async (suggestion: StewardMetadataSuggestion) => {
    if (frontmatterMeta.parseError) {
      throw new Error('Fix YAML parse errors before accepting this purpose proposal.')
    }
    setDraft(current => withStewardSuggestion(current, suggestion))
  }, [frontmatterMeta.parseError, setDraft])

  return { draftFrontmatter, displayDraft, frontmatterMeta, memorizedSessions, setDraftFrontmatterYaml, handleApplyStewardSuggestion }
}
