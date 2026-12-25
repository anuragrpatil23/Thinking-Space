import { showTabErrorNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import { useState } from 'react'
import { useSettingsAutoSaveBlock, useSettingsDraftBlock } from '@/components/lego_blocks/hooks/shared/useSettingsAutoSaveBlock'
import { tellFailureBlock } from '@/services/lego_blocks/units/debugLogBlock'
import { setMoonSceneIdleAnimationsEnabledOrch, setMoonSceneMessagesPreferenceOrch, MoonSceneMessagePreferenceBlock } from '@/services/orchestrators/vaultUiPreferencesOrch'

function createMoonSceneMessageId(): string {
  return `moon-scene-message-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

/** Settings ▸ Moon scene: the moon's messages (draft, saved) and idle animations. Moved out of SettingsOrch.tsx unchanged (2026-12-18). */
export function useMoonSceneSettingsBlock() {
  const [moonSceneMessagesSaved, setMoonSceneMessagesSaved] = useState<MoonSceneMessagePreferenceBlock[]>([])
  const { draft: moonSceneMessagesDraft, dirty: moonSceneMessagesDirty, edit, wasSaved, follow: setMoonSceneMessagesDraft } = useSettingsDraftBlock<MoonSceneMessagePreferenceBlock[]>([])
  const [moonSceneIdleAnimationsEnabled, setMoonSceneIdleAnimationsEnabled] = useState(true)
  const updateMoonSceneIdleAnimationsEnabled = (next: boolean) => {
    setMoonSceneIdleAnimationsEnabled(next)
    void setMoonSceneIdleAnimationsEnabledOrch(next).catch(err => tellFailureBlock('The moon scene setting could not be saved. It may be back to the old choice after a restart.', err, 'Settings'))
  }

  /** Adds an empty message and gives its id, so the page can open it to be written. */
  const onAddMoonSceneMessage = (): string => {
    const id = createMoonSceneMessageId()
    edit(prev => [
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
    return id
  }

  const onUpdateMoonSceneMessage = (
    messageId: string,
    patch: Partial<MoonSceneMessagePreferenceBlock>,
  ) => {
    edit(prev => prev.map(entry => (
      entry.id === messageId ? { ...entry, ...patch } : entry
    )))
  }

  const onRemoveMoonSceneMessage = (messageId: string) => {
    edit(prev => prev.filter(entry => entry.id !== messageId))
  }

  const onSaveMoonSceneMessages = async () => {
    const sanitized = moonSceneMessagesDraft
      .map(entry => ({ ...entry, text: entry.text.trim() }))
      .filter(entry => entry.text.length > 0)
    try {
      const saved = await setMoonSceneMessagesPreferenceOrch(sanitized)
      setMoonSceneMessagesSaved(saved.moonSceneMessages)
      // The draft stays as typed: it saves while you type, and trimming it would eat the space before the next word.
      wasSaved(moonSceneMessagesDraft)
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
    restore: messages => edit(() => messages),
    saved: moonSceneMessagesSaved,
    what: 'Moon messages',
  })
  return { setMoonSceneMessagesSaved, moonSceneMessagesDraft, setMoonSceneMessagesDraft, moonSceneMessagesDirty, moonSceneIdleAnimationsEnabled, setMoonSceneIdleAnimationsEnabled, updateMoonSceneIdleAnimationsEnabled, onAddMoonSceneMessage, onUpdateMoonSceneMessage, onRemoveMoonSceneMessage, onSaveMoonSceneMessages }
}
