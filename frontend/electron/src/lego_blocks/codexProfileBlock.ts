import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

const CODEX_PROFILE_ROOT = path.join(os.homedir(), '.thinking-space', 'codex-profiles');
const DEFAULT_CODEX_HOME = path.join(os.homedir(), '.codex');
const ACTIVE_PROFILE_STATE_PATH = path.join(CODEX_PROFILE_ROOT, 'active-profile.json');

let activeCodexHomeOverrideBlock: string | null = null;

interface PersistedActiveCodexProfileStateBlock {
  activeHomePath: string;
}

function normalizeComparablePathBlock(input: string | null | undefined): string | null {
  if (!input) return null;
  const trimmed = input.trim();
  if (!trimmed) return null;
  try {
    return fs.realpathSync.native(trimmed);
  } catch {
    return path.resolve(trimmed);
  }
}

function readPersistedActiveCodexHomeBlock(): string | null {
  try {
    const raw = fs.readFileSync(ACTIVE_PROFILE_STATE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as PersistedActiveCodexProfileStateBlock;
    return normalizeComparablePathBlock(parsed.activeHomePath);
  } catch {
    return null;
  }
}

function applyActiveCodexHomeToProcessBlock(homePath: string): string {
  const normalized = normalizeComparablePathBlock(homePath) ?? homePath;
  activeCodexHomeOverrideBlock = normalized;
  process.env.CODEX_HOME = normalized;
  return normalized;
}

function resolveActiveCodexHomeBlock(): string {
  return normalizeComparablePathBlock(activeCodexHomeOverrideBlock)
    ?? normalizeComparablePathBlock(process.env.CODEX_HOME)
    ?? readPersistedActiveCodexHomeBlock()
    ?? normalizeComparablePathBlock(DEFAULT_CODEX_HOME)
    ?? DEFAULT_CODEX_HOME;
}

export function initializeCodexProfileBlock(): void {
  applyActiveCodexHomeToProcessBlock(resolveActiveCodexHomeBlock());
}
