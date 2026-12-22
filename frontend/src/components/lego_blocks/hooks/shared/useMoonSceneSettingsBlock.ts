import { showTabErrorNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import { useState } from 'react'
import { useSettingsAutoSaveBlock } from '@/components/lego_blocks/hooks/shared/useSettingsAutoSaveBlock'
import { tellFailureBlock } from '@/services/lego_blocks/units/debugLogBlock'
import { setMoonSceneIdleAnimationsEnabledOrch, setMoonSceneMessagesPreferenceOrch, MoonSceneMessagePreferenceBlock } from '@/services/orchestrators/vaultUiPreferencesOrch'

function createMoonSceneMessageId(): string {
  return `moon-scene-message-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

/** Settings ▸ Moon scene: the moon's messages (draft, saved) and idle animations. Moved out of SettingsOrch.tsx unchanged (2026-12-18). */
export function useMoonSceneSettingsBlock() {
  const [moonSceneMessagesSaved, setMoonSceneMessagesSaved] = useState<MoonSceneMessagePreferenceBlock[]>([])
  const [moonSceneMessagesDraft, setMoonSceneMessagesDraft] = useState<MoonSceneMessagePreferenceBlock[]>([])
  const [moonSceneMessagesDirty, setMoonSceneMessagesDirty] = useState(false)
  const [moonSceneIdleAnimationsEnabled, setMoonSceneIdleAnimationsEnabled] = useState(true)
  const updateMoonSceneIdleAnimationsEnabled = (next: boolean) => {
    setMoonSceneIdleAnimationsEnabled(next)
    void setMoonSceneIdleAnimationsEnabledOrch(next).catch(err => tellFailureBlock('The moon scene setting could not be saved. It may be back to the old choice after a restart.', err, 'Settings'))
  }

  /** Adds an empty message and gives its id, so the page can open it to be written. */
  const onAddMoonSceneMessage = (): string => {
    const id = createMoonSceneMessageId()
    setMoonSceneMessagesDraft(prev => [
      ...prev,
      {
        id,
        speaker: 'clawd',
        text: '',
        startTime: '09:00',
        endTime: '10:00',
        animation: 'wave',
        enabled: true,
      },
    ])
    setMoonSceneMessagesDirty(true)
    return id
  }

  const onUpdateMoonSceneMessage = (
    messageId: string,
    patch: Partial<MoonSceneMessagePreferenceBlock>,
  ) => {
    setMoonSceneMessagesDraft(prev => prev.map(entry => (
      entry.id === messageId ? { ...entry, ...patch } : entry
    )))
    setMoonSceneMessagesDirty(true)
  }

  const onRemoveMoonSceneMessage = (messageId: string) => {
    setMoonSceneMessagesDraft(prev => prev.filter(entry => entry.id !== messageId))
    setMoonSceneMessagesDirty(true)
  }

  const onSaveMoonSceneMessages = async () => {
    const sanitized = moonSceneMessagesDraft
      .map(entry => ({ ...entry, text: entry.text.trim() }))
      .filter(entry => entry.text.length > 0)
    try {
      const saved = await setMoonSceneMessagesPreferenceOrch(sanitized)
      setMoonSceneMessagesSaved(saved.moonSceneMessages)
      // The draft stays as typed: it saves while you type, and trimming it would eat the space before the next word.
      setMoonSceneMessagesDirty(false)
    } catch (err) {
      showTabErrorNoticeBlock('Could not save moon scene messages', err)
      throw err
    }
  }

  useSettingsAutoSaveBlock({
    draft: moonSceneMessagesDraft,
    dirty: moonSceneMessagesDirty,
    // A message with no words yet is still being written.
    ready: moonSceneMessagesDraft.every(entry => entry.text.trim().length > 0),
    save: onSaveMoonSceneMessages,
    restore: (messages) => { setMoonSceneMessagesDraft(messages); setMoonSceneMessagesDirty(true) },
    saved: moonSceneMessagesSaved,
    what: 'Moon messages',
  })
  return { setMoonSceneMessagesSaved, moonSceneMessagesDraft, setMoonSceneMessagesDraft, moonSceneMessagesDirty, moonSceneIdleAnimationsEnabled, setMoonSceneIdleAnimationsEnabled, updateMoonSceneIdleAnimationsEnabled, onAddMoonSceneMessage, onUpdateMoonSceneMessage, onRemoveMoonSceneMessage, onSaveMoonSceneMessages }
}
