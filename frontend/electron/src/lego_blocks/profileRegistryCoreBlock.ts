import * as fs from 'fs';
import * as path from 'path';
import { randomUUID } from 'crypto';
import { atomicWriteFileSyncBlock } from './atomicWriteBlock';
import { readJsonToChangeSyncBlock } from './jsonFileBlock';

// The workspace profiles as a file, and what one may be. Without Electron, so
// `thinkspc settings` (an agent on this Mac) changes profiles by the same rules
// as main; profileRegistryBlock.ts is main's copy, bound to the app's folder.

export const DEFAULT_PROFILE_ID_BLOCK = 'default';

export interface ProfileRecordBlock {
  id: string;
  name: string;
  /** null for the default profile — its root lives in state/vault-root.json. */
  vaultRoot: string | null;
  /** CSS color for the window's sidebar accent; null = no accent. */
  accentColor: string | null;
  /** Short avatar glyph (emoji from the preset picker); null = initial of name. */
  icon: string | null;
}

interface ProfilesFilePayloadBlock {
  profiles: ProfileRecordBlock[];
}

export interface ProfileRegistryDepsBlock {
  /** Asked for each time: the app's folder is not known when this is put together. */
  file: () => string;
  defaultName: () => string;
  defaultRoot: () => string | null;
}

function normalizeNameBlock(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed.slice(0, 64) : null;
}

function normalizeAccentColorBlock(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  // Only accept simple color literals (hex or named) — this string ends up in
  // a CSS custom property in the renderer, so keep the grammar tight.
  if (!/^#[0-9a-fA-F]{3,8}$/.test(trimmed) && !/^[a-zA-Z]{1,24}$/.test(trimmed)) return null;
  return trimmed;
}

function normalizeIconBlock(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  // A single emoji (possibly multi-code-unit) from the preset picker. Rendered
  // as text content only, but keep it short and free of markup characters.
  if (trimmed.length === 0 || trimmed.length > 8 || /[<>&"'`]/.test(trimmed)) return null;
  return trimmed;
}

function normalizeVaultRootBlock(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? path.resolve(trimmed) : null;
}

export function createProfileRegistryBlock(deps: ProfileRegistryDepsBlock) {
  function synthesizeDefaultProfileBlock(): ProfileRecordBlock {
    return { id: DEFAULT_PROFILE_ID_BLOCK, name: deps.defaultName(), vaultRoot: null, accentColor: null, icon: null };
  }

  function normalizeRecordBlock(value: unknown): ProfileRecordBlock | null {
    if (!value || typeof value !== 'object') return null;
    const record = value as Record<string, unknown>;
    const id = typeof record.id === 'string' && record.id.trim().length > 0 ? record.id.trim() : null;
    if (!id) return null;
    const isDefault = id === DEFAULT_PROFILE_ID_BLOCK;
    const vaultRoot = isDefault ? null : normalizeVaultRootBlock(record.vaultRoot);
    if (!isDefault && !vaultRoot) return null;
    // A stored literal "Main" is the old synthesized default, not a user choice —
    // upgrade it to the personalized name (renaming to anything else sticks).
    const storedName = normalizeNameBlock(record.name);
    return {
      id,
      name: (isDefault && (!storedName || storedName === 'Main'))
        ? deps.defaultName()
        : storedName ?? 'Profile',
      vaultRoot,
      accentColor: normalizeAccentColorBlock(record.accentColor),
      icon: normalizeIconBlock(record.icon),
    };
  }

  function recordsOfBlock(value: unknown): ProfileRecordBlock[] {
    const { profiles } = (value ?? {}) as Partial<ProfilesFilePayloadBlock>;
    if (!Array.isArray(profiles)) return [];
    const seen = new Set<string>();
    const records: ProfileRecordBlock[] = [];
    for (const entry of profiles) {
      const normalized = normalizeRecordBlock(entry);
      if (!normalized || seen.has(normalized.id)) continue;
      seen.add(normalized.id);
      records.push(normalized);
    }
    return records;
  }

  function readProfilesFileBlock(): ProfileRecordBlock[] {
    try {
      return recordsOfBlock(JSON.parse(fs.readFileSync(deps.file(), 'utf-8')));
    } catch {
      return [];
    }
  }

  function writeProfilesFileBlock(profiles: ProfileRecordBlock[]): void {
    const payload: ProfilesFilePayloadBlock = { profiles };
    atomicWriteFileSyncBlock(deps.file(), JSON.stringify(payload, null, 2), 0o600);
  }

  /** All profiles, default first. The default record is synthesized if the file
   *  doesn't mention it, so callers can always rely on it existing. */
  const listProfilesBlock = (): ProfileRecordBlock[] => withDefaultBlock(readProfilesFileBlock());
  /** The same list for a change to it. Throws when the file is there and cannot be read: a change to none would end them all. */
  const profilesToChangeBlock = (): ProfileRecordBlock[] => withDefaultBlock(recordsOfBlock(readJsonToChangeSyncBlock(deps.file())));

  function withDefaultBlock(stored: ProfileRecordBlock[]): ProfileRecordBlock[] {
    const defaultRecord = stored.find((p) => p.id === DEFAULT_PROFILE_ID_BLOCK) ?? synthesizeDefaultProfileBlock();
    const rest = stored.filter((p) => p.id !== DEFAULT_PROFILE_ID_BLOCK);
    return [defaultRecord, ...rest];
  }

  function getProfileBlock(profileId: string): ProfileRecordBlock | null {
    return listProfilesBlock().find((p) => p.id === profileId) ?? null;
  }

  /** The vault root a profile's windows operate on. */
  function resolveProfileVaultRootBlock(profile: ProfileRecordBlock): string | null {
    if (profile.id === DEFAULT_PROFILE_ID_BLOCK) return deps.defaultRoot();
    return profile.vaultRoot;
  }

  function assertVaultNotClaimedBlock(vaultRoot: string, excludeProfileId?: string): void {
    const resolved = path.resolve(vaultRoot);
    for (const profile of listProfilesBlock()) {
      if (excludeProfileId && profile.id === excludeProfileId) continue;
      const owned = resolveProfileVaultRootBlock(profile);
      if (owned && path.resolve(owned) === resolved) {
        throw new Error(`That folder is already used by the "${profile.name}" profile.`);
      }
    }
  }

  function createProfileBlock(input: {
    name: string;
    vaultRoot: string;
    accentColor?: string | null;
    icon?: string | null;
  }): ProfileRecordBlock {
    const name = normalizeNameBlock(input.name);
    const vaultRoot = normalizeVaultRootBlock(input.vaultRoot);
    if (!name) throw new Error('Profile name is required.');
    if (!vaultRoot) throw new Error('Profile vault folder is required.');
    const profiles = profilesToChangeBlock();
    assertVaultNotClaimedBlock(vaultRoot);
    const record: ProfileRecordBlock = {
      id: randomUUID().slice(0, 8),
      name,
      vaultRoot,
      accentColor: normalizeAccentColorBlock(input.accentColor) ?? null,
      icon: normalizeIconBlock(input.icon) ?? null,
    };
    writeProfilesFileBlock([...profiles, record]);
    return record;
  }

  function updateProfileBlock(
    profileId: string,
    patch: { name?: string; accentColor?: string | null; icon?: string | null; vaultRoot?: string },
  ): ProfileRecordBlock {
    const profiles = profilesToChangeBlock();
    const index = profiles.findIndex((p) => p.id === profileId);
    if (index < 0) throw new Error('Profile not found.');
    const current = profiles[index];
    const next: ProfileRecordBlock = { ...current };
    if (patch.name !== undefined) {
      const name = normalizeNameBlock(patch.name);
      if (!name) throw new Error('Profile name is required.');
      next.name = name;
    }
    if (patch.accentColor !== undefined) {
      next.accentColor = normalizeAccentColorBlock(patch.accentColor);
    }
    if (patch.icon !== undefined) {
      next.icon = normalizeIconBlock(patch.icon);
    }
    if (patch.vaultRoot !== undefined && profileId !== DEFAULT_PROFILE_ID_BLOCK) {
      const vaultRoot = normalizeVaultRootBlock(patch.vaultRoot);
      if (!vaultRoot) throw new Error('Profile vault folder is required.');
      assertVaultNotClaimedBlock(vaultRoot, profileId);
      next.vaultRoot = vaultRoot;
    }
    const updated = [...profiles];
    updated[index] = next;
    writeProfilesFileBlock(updated);
    return next;
  }

  function deleteProfileBlock(profileId: string): void {
    if (profileId === DEFAULT_PROFILE_ID_BLOCK) throw new Error('The default profile cannot be deleted.');
    const profiles = profilesToChangeBlock();
    if (!profiles.some((p) => p.id === profileId)) throw new Error('Profile not found.');
    writeProfilesFileBlock(profiles.filter((p) => p.id !== profileId));
  }

  return {
    list: listProfilesBlock,
    get: getProfileBlock,
    rootOf: resolveProfileVaultRootBlock,
    create: createProfileBlock,
    update: updateProfileBlock,
    remove: deleteProfileBlock,
    /** Throws when another profile has that folder. */
    assertFree: assertVaultNotClaimedBlock,
  };
}
