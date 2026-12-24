import { app } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import { atomicWriteFileSyncBlock } from './atomicWriteBlock';

// The Open Source AI base URL, as the CSP needs it. The address itself is kept with
// its key (aiKeysCoreBlock.ts), and main notes it here when it is saved
// (aiKeysIpcBlock.ts), because `connect-src` is built at startup, before any window,
// and must permit fetch() to that origin. Read by setupContentSecurityPolicy().

interface PersistedOpensourceAiBaseUrlPayloadBlock {
  baseUrl: string | null;
}

const PERSISTED_OPENSOURCE_AI_BASE_URL_RELATIVE_PATH_BLOCK = path.join(
  'state',
  'opensource-ai-base-url.json',
);

function getPersistedOpensourceAiBaseUrlPathBlock(): string {
  return path.join(
    app.getPath('userData'),
    PERSISTED_OPENSOURCE_AI_BASE_URL_RELATIVE_PATH_BLOCK,
  );
}

function normalizeOpensourceAiBaseUrlValueBlock(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const normalized = value.trim();
  return normalized.length > 0 ? normalized : null;
}

export function readPersistedOpensourceAiBaseUrlBlock(): string | null {
  const filePath = getPersistedOpensourceAiBaseUrlPathBlock();
  try {
    const raw = fs.readFileSync(filePath, 'utf-8');
    if (!raw.trim()) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedOpensourceAiBaseUrlPayloadBlock>;
    return normalizeOpensourceAiBaseUrlValueBlock(parsed.baseUrl);
  } catch {
    return null;
  }
}

export function writePersistedOpensourceAiBaseUrlBlock(baseUrl: string | null): void {
  const normalized = normalizeOpensourceAiBaseUrlValueBlock(baseUrl);
  const payload: PersistedOpensourceAiBaseUrlPayloadBlock = { baseUrl: normalized };
  atomicWriteFileSyncBlock(getPersistedOpensourceAiBaseUrlPathBlock(), JSON.stringify(payload, null, 2), 0o600);
}
