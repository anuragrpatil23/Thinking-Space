import { registerPlugin } from '@capacitor/core'

// The iPhone's and iPad's Keychain, through SecretStorePlugin.swift. Two names and
// no more; the plugin refuses any other. Rules: docs/contracts/SECURITY.md.

interface SecretStorePluginBlock {
  get(options: { name: string }): Promise<{ value: string | null }>
  set(options: { name: string; value: string }): Promise<void>
  remove(options: { name: string }): Promise<void>
}

export type KeychainNameBlock = 'ai-keys' | 'github-token'

const SecretStore = registerPlugin<SecretStorePluginBlock>('SecretStore')

/** What is saved, or null when nothing is. Rejects when the Keychain cannot answer. */
export async function readKeychainBlock(name: KeychainNameBlock): Promise<string | null> {
  return (await SecretStore.get({ name })).value ?? null
}

export async function writeKeychainBlock(name: KeychainNameBlock, value: string): Promise<void> {
  await SecretStore.set({ name, value })
}

export async function removeKeychainBlock(name: KeychainNameBlock): Promise<void> {
  await SecretStore.remove({ name })
}
