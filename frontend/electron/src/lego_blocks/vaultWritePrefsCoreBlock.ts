import * as fs from 'fs';
import * as path from 'path';
import { atomicWriteFileSyncBlock } from './atomicWriteBlock';
import { readJsonToChangeSyncBlock } from './jsonFileBlock';

// The file of what the app may write into each vault, without Electron, so
// `thinkspc settings` keeps the same one. What the two choices mean, and why
// they are kept by vault: vaultWritePrefsPersistenceBlock.ts.

export interface VaultWritePrefEntryBlock {
  writeAiRaw: boolean | null;
  writeAiActivity: boolean | null;
}

export interface PersistedVaultWritePrefsPayloadBlock {
  // Legacy app-global fields — preserved verbatim for old builds, never
  // consulted by current code.
  writeAiRaw: boolean | null;
  writeAiActivity: boolean | null;
  vaults: Record<string, VaultWritePrefEntryBlock>;
}

function normalizeTristateBooleanBlock(value: unknown): boolean | null {
  if (value === true || value === false) return value;
  return null;
}

// Canonical map key for a vault root — resolves relative segments and drops
// the trailing separator so `/vault/` and `/vault` land on the same entry.
export function vaultPrefKeyBlock(vaultRoot: string): string {
  const resolved = path.resolve(vaultRoot.trim());
  return resolved.length > 1 && resolved.endsWith(path.sep)
    ? resolved.slice(0, -1)
    : resolved;
}

function normalizeVaultEntryBlock(value: unknown): VaultWritePrefEntryBlock {
  const record = (value && typeof value === 'object' ? value : {}) as Partial<VaultWritePrefEntryBlock>;
  return {
    writeAiRaw: normalizeTristateBooleanBlock(record.writeAiRaw),
    writeAiActivity: normalizeTristateBooleanBlock(record.writeAiActivity),
  };
}

const EMPTY_PREFS: PersistedVaultWritePrefsPayloadBlock = {
  writeAiRaw: null,
  writeAiActivity: null,
  vaults: {},
};

function normalizePayloadBlock(value: unknown): PersistedVaultWritePrefsPayloadBlock {
  const parsed = (value && typeof value === 'object' ? value : {}) as Partial<PersistedVaultWritePrefsPayloadBlock>;
  const vaults: Record<string, VaultWritePrefEntryBlock> = {};
  if (parsed.vaults && typeof parsed.vaults === 'object') {
    for (const [key, entry] of Object.entries(parsed.vaults)) {
      vaults[key] = normalizeVaultEntryBlock(entry);
    }
  }
  return {
    writeAiRaw: normalizeTristateBooleanBlock(parsed.writeAiRaw),
    writeAiActivity: normalizeTristateBooleanBlock(parsed.writeAiActivity),
    vaults,
  };
}

export function readVaultWritePrefsFileBlock(filePath: string): PersistedVaultWritePrefsPayloadBlock {
  try {
    const raw = fs.readFileSync(filePath, 'utf-8');
    return raw.trim() ? normalizePayloadBlock(JSON.parse(raw)) : { ...EMPTY_PREFS, vaults: {} };
  } catch {
    return { ...EMPTY_PREFS, vaults: {} };
  }
}

function persistVaultWritePrefsBlock(filePath: string, payload: PersistedVaultWritePrefsPayloadBlock): void {
  atomicWriteFileSyncBlock(filePath, JSON.stringify(payload, null, 2), 0o600);
}

/** Throws when the file is there and cannot be read: every other vault's choice is in it. */
export function writeVaultWritePrefFileBlock(
  filePath: string,
  vaultRoot: string,
  patch: Partial<VaultWritePrefEntryBlock>,
): VaultWritePrefEntryBlock {
  const key = vaultPrefKeyBlock(vaultRoot);
  const current = normalizePayloadBlock(readJsonToChangeSyncBlock(filePath));
  const existing = current.vaults[key] ?? { writeAiRaw: null, writeAiActivity: null };
  const next: VaultWritePrefEntryBlock = {
    writeAiRaw:
      patch.writeAiRaw === undefined
        ? existing.writeAiRaw
        : normalizeTristateBooleanBlock(patch.writeAiRaw),
    writeAiActivity:
      patch.writeAiActivity === undefined
        ? existing.writeAiActivity
        : normalizeTristateBooleanBlock(patch.writeAiActivity),
  };
  current.vaults[key] = next;
  persistVaultWritePrefsBlock(filePath, current);
  return next;
}
