import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

/** The vault to test on: the environment's, else the one the app has open. */
export function vaultRoot() {
  const fromEnv = process.env.THINKSPC_VAULT_ROOT || process.env.LTM_VAULT_ROOT
  if (fromEnv) return fromEnv
  try {
    const { vaultRoot: root } = JSON.parse(readFileSync(join(homedir(), '.thinking-space', 'config.json'), 'utf-8'))
    if (root) return root
  } catch { /* said below */ }
  throw new Error('No vault: set THINKSPC_VAULT_ROOT, or open the app once.')
}
