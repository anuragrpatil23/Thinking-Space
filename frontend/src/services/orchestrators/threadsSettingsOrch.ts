import { readProjectsBlock } from '@/services/lego_blocks/integrations/projectsStorageBlock'
import type { ThreadsSettingsBlock } from '@/services/lego_blocks/units/threadsSettingsBlock'

// Where the person's conversations with their sessions are kept on GitHub, and
// what never goes there. Kept by main on this computer, outside the vault, so
// that no page can change it alone (electron/src/lego_blocks/threadsSettingsCoreBlock.ts).

export type { ThreadsSettingsBlock }

/** Only the desktop app reaches GitHub for a tab, and only a computer runs the sessions. */
export const isThreadsSettingsOfferedOrch = (): boolean => typeof window !== 'undefined' && Boolean(window.electronAPI?.threadsSettingsRead)

const api = () => {
  const { threadsSettingsRead: read, threadsSettingsSave: save } = window.electronAPI ?? {}
  if (!read || !save) throw new Error('This can be chosen in the desktop app only.')
  return { read, save }
}

export async function loadThreadsSettingsOrch(): Promise<{ settings: ThreadsSettingsBlock; projects: string[] }> {
  const [settings, projects] = await Promise.all([api().read(), readProjectsBlock().catch(() => [])])
  return { settings, projects: projects.map(project => project.key).filter(Boolean) }
}

/** What is kept after it: the same as before when the person said no in the app's own question. */
export async function saveThreadsSettingsOrch(next: ThreadsSettingsBlock): Promise<ThreadsSettingsBlock> {
  try {
    return await api().save(next)
  } catch (error) {
    // Electron puts the name of the call before the words meant for the person.
    throw new Error((error instanceof Error ? error.message : String(error)).replace(/^Error invoking remote method '[^']*': (?:Error: )?/, ''))
  }
}
