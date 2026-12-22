// How a change to a setting the page keeps gets from an agent to the page:
//
//   ~/.thinking-space/settings/<profile>/changes/<time>-<id>.json   one change, waiting
//   ~/.thinking-space/settings/<profile>/refused/<setting>.json     the last one the app would not take, and why
//   ~/.thinking-space/settings/<profile>/now.json                   what the page has, as it last said
//
// `thinkspc settings set` writes a change; main hands it to the profile's page,
// which sets it the way Settings does and reads it back; only then is the file
// removed. With the app closed it waits for the next start. A crash at any step
// leaves the change waiting, and setting the same value twice does no harm.
//
// Not in the vault on purpose: anything a page or another device runs can write
// there (docs/contracts/SECURITY.md). No secret is ever in it.

import { randomBytes } from 'crypto';
import { promises as fs, existsSync, readdirSync, readFileSync } from 'fs';
import * as os from 'os';
import * as path from 'path';
import { atomicWriteFileBlock } from './atomicWriteBlock';
import { PAGE_SECRETS_BLOCK, PAGE_SETTINGS_BLOCK } from './pageSettingsCatalogBlock';
import { checkSettingValueBlock } from './settingValueBlock';

/** Not a setting: "a settings file was changed, read them again". */
export const REREAD_SETTINGS_BLOCK = '@reread';

export interface WaitingSettingBlock { id: string; name: string; value?: unknown }
export interface PageSettingsNowBlock { at: string; values: Record<string, unknown>; secrets: Record<string, boolean> }

const CHANGE_ID = /^\d{13,16}-[0-9a-f]{12}$/;
const PROFILE_ID = /^[A-Za-z0-9-]{1,64}$/;

export const settingsQueueRootBlock = (home: string = os.homedir()): string => path.join(home, '.thinking-space', 'settings');

export function createSettingsQueueBlock(root: string = settingsQueueRootBlock()) {
  const folder = (profile: string, ...parts: string[]) => {
    if (!PROFILE_ID.test(profile)) throw new Error('That is not a profile.');
    return path.join(root, profile, ...parts);
  };
  const changeFile = (profile: string, id: string) => {
    if (typeof id !== 'string' || !CHANGE_ID.test(id)) throw new Error('That is not a waiting change.');
    return folder(profile, 'changes', `${id}.json`);
  };
  const refusedFile = (profile: string, name: string) => folder(profile, 'refused', `${name.replace(/[^\w.@-]/g, '_')}.json`);
  const save = async (file: string, value: unknown) => {
    await fs.mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
    await atomicWriteFileBlock(file, `${JSON.stringify(value, null, 2)}\n`, 'utf-8', 0o600);
  };
  let last = 0;

  return {
    root,

    /** Leave a change for the app. The name and value were checked by whoever calls, and are again by main. */
    async add(profile: string, name: string, value?: unknown): Promise<string> {
      // Later changes sort after earlier ones, also two in one millisecond.
      last = Math.max(Date.now(), last + 1);
      const id = `${last}-${randomBytes(6).toString('hex')}`;
      if (name !== REREAD_SETTINGS_BLOCK) await fs.rm(refusedFile(profile, name), { force: true });
      await save(changeFile(profile, id), { name, value });
      return id;
    },

    isWaiting: (profile: string, id: string): boolean => existsSync(changeFile(profile, id)),

    /**
     * What waits, oldest first. A file that names no setting, or holds a value it
     * may not have, is given apart: it is never handed to a page.
     */
    waiting(profile: string): { changes: WaitingSettingBlock[]; bad: Array<{ id: string; name: string; why: string }> } {
      let names: string[];
      try { names = readdirSync(folder(profile, 'changes')); } catch { return { changes: [], bad: [] }; }
      const changes: WaitingSettingBlock[] = [];
      const bad: Array<{ id: string; name: string; why: string }> = [];
      for (const id of names.filter(name => name.endsWith('.json')).map(name => name.slice(0, -5)).filter(name => CHANGE_ID.test(name)).sort()) {
        let name = 'unknown';
        try {
          const given = JSON.parse(readFileSync(changeFile(profile, id), 'utf-8')) as { name?: unknown; value?: unknown };
          if (typeof given.name === 'string') name = given.name;
          if (name === REREAD_SETTINGS_BLOCK) { changes.push({ id, name }); continue; }
          const setting = Object.prototype.hasOwnProperty.call(PAGE_SETTINGS_BLOCK, name) ? PAGE_SETTINGS_BLOCK[name] : undefined;
          if (!setting) throw new Error('There is no such setting.');
          changes.push({ id, name, value: checkSettingValueBlock(setting.kind, given.value) });
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue;
          bad.push({ id, name, why: error instanceof Error ? error.message : String(error) });
        }
      }
      return { changes, bad };
    },

    /** The page has it, and read it back. */
    async done(profile: string, id: string): Promise<void> {
      await fs.rm(changeFile(profile, id), { force: true });
    },

    /** The app would not take it: kept with the reason, so `settings get` can say so. */
    async refuse(profile: string, id: string, name: string, why: string): Promise<void> {
      await save(refusedFile(profile, name), { name, why: why.slice(0, 500), at: new Date().toISOString() });
      await fs.rm(changeFile(profile, id), { force: true });
    },

    refusal(profile: string, name: string): string | null {
      try { return String((JSON.parse(readFileSync(refusedFile(profile, name), 'utf-8')) as { why?: unknown }).why ?? ''); } catch { return null; }
    },

    /** Keep what the page says it has: only names on the list, with values they may have, and yes or no for a secret. */
    async saveNow(profile: string, given: unknown): Promise<void> {
      const { values, secrets } = (given ?? {}) as { values?: unknown; secrets?: unknown };
      const kept: PageSettingsNowBlock = { at: new Date().toISOString(), values: {}, secrets: {} };
      for (const [name, setting] of Object.entries(PAGE_SETTINGS_BLOCK)) {
        const value = (values as Record<string, unknown> | undefined)?.[name];
        if (value === undefined) continue;
        try { kept.values[name] = checkSettingValueBlock(setting.kind, value); } catch { /* an older choice this list no longer allows: not said */ }
      }
      for (const name of PAGE_SECRETS_BLOCK) kept.secrets[name] = (secrets as Record<string, unknown> | undefined)?.[name] === true;
      await save(folder(profile, 'now.json'), kept);
    },

    /** Null when the app has never said. */
    now(profile: string): PageSettingsNowBlock | null {
      try { return JSON.parse(readFileSync(folder(profile, 'now.json'), 'utf-8')) as PageSettingsNowBlock; } catch { return null; }
    },
  };
}

export type SettingsQueueBlock = ReturnType<typeof createSettingsQueueBlock>;
