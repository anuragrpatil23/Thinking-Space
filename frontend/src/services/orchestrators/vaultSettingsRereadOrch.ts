import { PROJECTS_CHANGE_EVENT_BLOCK } from '@/services/lego_blocks/integrations/projectsStorageBlock'
import { loadTabFolderGrantsOrch, TAB_FOLDER_GRANTS_CHANGED_EVENT_ORCH } from '@/services/orchestrators/tabFolderGrantsOrch'
import { readUserProfileOrch } from '@/services/orchestrators/userProfileOrch'
import { rereadVaultUiPreferencesOrch, VAULT_UI_PREFERENCES_CHANGED_EVENT_ORCH } from '@/services/orchestrators/vaultUiPreferencesOrch'

/**
 * An agent changed a settings file in the vault: read again what the app holds of them.
 * Feeds, web sites and a tab's own choices are read by their pages when they open.
 */
export async function rereadVaultSettingsOrch(): Promise<void> {
  await Promise.all([
    rereadVaultUiPreferencesOrch(),
    readUserProfileOrch(),
    // Not readable just now: every tab keeps what it had, and the rest is still told.
    loadTabFolderGrantsOrch().catch(() => undefined),
  ])
  window.dispatchEvent(new CustomEvent(TAB_FOLDER_GRANTS_CHANGED_EVENT_ORCH))
  window.dispatchEvent(new CustomEvent(PROJECTS_CHANGE_EVENT_BLOCK))
  // Also when ui.json is the same: whoever hears this reads the tabs' names again too.
  window.dispatchEvent(new CustomEvent(VAULT_UI_PREFERENCES_CHANGED_EVENT_ORCH))
}
