import { getVaultFS, type VaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import {
  AI_ACTIVITY_SESSION_DIGEST_CACHE_TASK_ID,
  parseProjectSessionDigestJsonBlock,
  parseProjectSessionDigestMarkdownBlock,
  sessionDigestCacheKeyBlock,
  sessionDigestProjectDirBlock,
  SESSIONS_ROOT,
  sessionDigestVaultRelPathBlock,
  stringifyProjectSessionDigestJsonBlock,
  stringifyProjectSessionDigestMarkdownBlock,
  type ProjectSessionDigest,
} from '@/services/lego_blocks/units/aiActivitySessionDigestBlock'
import {
  intelligenceCacheAvailableBlock,
  readIntelligenceCacheBlock,
  writeIntelligenceCacheBlock,
} from '@/services/lego_blocks/integrations/intelligence/intelligenceCacheBlock'
import { getVaultWriteAiActivityEnabled } from '@/services/lego_blocks/units/vaultWritePrefsBlock'

// Two-tier store for per-session digests:
//   fast path: intelligence-cache sidecar JSON
//   durable path (opt-in): vault markdown mirror at
//     <vaultRoot>/ai-activity/sessions/<projectId>/<sessionId>.md
// Cache is warmed on vault hit so subsequent lookups don't re-read the file.
//
// Note what this store does NOT have: a legacy-address fallback. The chain
// store needed one because its address was derived and therefore moved; a
// session id is read off the transcript and never moves, so there is exactly
// one place a record can be, on every device, forever. If a lookup misses, the
// record does not exist — no second guess, no `legacy` parameter threaded
// through every caller.

async function ensureVaultDir(fs: VaultFS, dir: string): Promise<void> {
  const segments = dir.split('/').filter(Boolean)
  let prefix = ''
  for (const seg of segments) {
    prefix = prefix ? `${prefix}/${seg}` : seg
    try {
      if (!(await fs.exists(prefix))) await fs.mkdir(prefix)
    } catch {
      // Concurrent create or already-exists — fine.
    }
  }
}

async function readFromCache(
  projectId: string,
  sessionId: string,
): Promise<ProjectSessionDigest | null> {
  if (!intelligenceCacheAvailableBlock()) return null
  const rec = await readIntelligenceCacheBlock(
    AI_ACTIVITY_SESSION_DIGEST_CACHE_TASK_ID,
    sessionDigestCacheKeyBlock(projectId, sessionId),
  )
  if (!rec) return null
  return parseProjectSessionDigestJsonBlock(rec.valueJson)
}

/** Null when there is no such file. One that is there and cannot be read throws: whoever writes next must not take it for missing. */
async function readBeforeWriting(
  projectId: string,
  sessionId: string,
): Promise<ProjectSessionDigest | null> {
  const fs = getVaultFS()
  if (!fs) return null
  const relPath = sessionDigestVaultRelPathBlock(projectId, sessionId)
  if (!(await fs.exists(relPath))) return null
  return parseProjectSessionDigestMarkdownBlock(await fs.read(relPath))
}

const readFromVault = (projectId: string, sessionId: string): Promise<ProjectSessionDigest | null> =>
  readBeforeWriting(projectId, sessionId).catch(() => null)

async function writeToVault(digest: ProjectSessionDigest): Promise<void> {
  if (!(await getVaultWriteAiActivityEnabled())) return
  const fs = getVaultFS()
  if (!fs) return
  const relPath = sessionDigestVaultRelPathBlock(digest.projectId, digest.sessionId)
  try {
    await ensureVaultDir(fs, relPath.slice(0, relPath.lastIndexOf('/')))
    await fs.write(relPath, stringifyProjectSessionDigestMarkdownBlock(digest))
    forgetRead(fs, relPath)
  } catch {
    // Vault write is best-effort — cache remains the source of truth.
  }
}

async function writeToCache(digest: ProjectSessionDigest): Promise<void> {
  if (!intelligenceCacheAvailableBlock()) return
  await writeIntelligenceCacheBlock({
    taskId: AI_ACTIVITY_SESSION_DIGEST_CACHE_TASK_ID,
    cacheKey: sessionDigestCacheKeyBlock(digest.projectId, digest.sessionId),
    providerId: 'ai-activity-session-digest',
    model: digest.model || 'unknown',
    generatedAt: digest.generatedAt,
    valueJson: stringifyProjectSessionDigestJsonBlock(digest),
  })
}

export async function getProjectSessionDigestBlock(
  projectId: string,
  sessionId: string,
): Promise<ProjectSessionDigest | null> {
  const cached = await readFromCache(projectId, sessionId)
  if (cached) return cached
  const fromVault = await readFromVault(projectId, sessionId)
  if (fromVault) {
    // Warm the cache so subsequent lookups don't re-hit the vault.
    await writeToCache(fromVault)
    return fromVault
  }
  return null
}

/** Store a derived record. The lines on the file stay: the person can have changed them on another device since this one last looked. */
export async function putProjectSessionDigestBlock(digest: ProjectSessionDigest): Promise<void> {
  let filed: ProjectSessionDigest | null
  try {
    filed = await readBeforeWriting(digest.projectId, digest.sessionId)
  } catch {
    // Its lines are not known now, so the file is left as it is.
    await writeToCache(digest)
    return
  }
  const next = filed ? { ...digest, undertaking: filed.undertaking } : digest
  await writeToCache(next)
  await writeToVault(next)
}

/** Every project with at least one stored session digest. The queue spans
 *  projects, and this is how it finds them without a registry read. */
export async function listSessionProjectsBlock(): Promise<string[]> {
  const fs = getVaultFS()
  try {
    return (await fs.list(SESSIONS_ROOT)).folders.slice().sort((a, b) => a.localeCompare(b))
  } catch {
    return []
  }
}

/**
 * Set the human `undertaking` field on a stored digest, leaving everything else
 * exactly as it was.
 *
 * Separate from `putProjectSessionDigestBlock` because the two writes mean
 * different things. A put replaces a *derived* record; this patches a *human*
 * one. Assignment is judgment, not derivation, so regeneration must never
 * clobber it — which is only guaranteed if assignment never round-trips through
 * the generation path.
 *
 * Returns null when there is no record to patch. That is deliberate: an
 * assignment to a session with no digest would have to invent the derived
 * fields to have something to write, and an invented record is worse than a
 * refused write.
 */
export async function patchSessionUndertakingBlock(
  projectId: string,
  sessionId: string,
  undertaking: string[],
): Promise<ProjectSessionDigest | null> {
  // The file first: this device's own copy can be older than what another one wrote.
  const existing = await readBeforeWriting(projectId, sessionId) ?? await readFromCache(projectId, sessionId)
  if (!existing) return null
  const next: ProjectSessionDigest = { ...existing, undertaking }

  // Writes the vault file DIRECTLY, deliberately bypassing
  // `getVaultWriteAiActivityEnabled`. That preference governs whether *derived*
  // AI-activity records get mirrored into the vault — a reasonable thing to
  // decline, because they can always be regenerated. An assignment cannot. It
  // is a human judgment with no other source, so honouring the mirror
  // preference here would silently discard the one field in this record that
  // nothing can reconstruct.
  // The index is read from the file, so a write that fails is said out loud: the
  // person would otherwise read "Filed" about something that did not happen.
  const fs = getVaultFS()
  const relPath = sessionDigestVaultRelPathBlock(projectId, sessionId)
  await ensureVaultDir(fs, relPath.slice(0, relPath.lastIndexOf('/')))
  await fs.write(relPath, stringifyProjectSessionDigestMarkdownBlock(next))
  forgetRead(fs, relPath)
  await writeToCache(next)
  return next
}

/**
 * Every stored session digest for a project.
 *
 * Reads the vault directory rather than the cache because this is the path the
 * organizer and the range composer use, and they must see records written on
 * another device. Missing directory reads as "no digests yet", not an error —
 * a project the user has never opened an AI session in is the normal case.
 */
export async function listProjectSessionDigestsBlock(
  projectId: string,
): Promise<ProjectSessionDigest[]> {
  const fs = getVaultFS()
  if (!fs) return []
  const dir = sessionDigestProjectDirBlock(projectId)
  const files = await stampedFilesIn(fs, dir)
  const digests = new Array<ProjectSessionDigest | null>(files.length).fill(null)
  let next = 0
  const worker = async () => {
    while (next < files.length) {
      const at = next++
      digests[at] = await readStamped(fs, `${dir}/${files[at].name}`, files[at].stamp)
    }
  }
  await Promise.all(Array.from({ length: READS_AT_ONCE }, worker))
  return digests
    .filter(digest => digest !== null)
    .sort((a, b) => Date.parse(a.startedIso) - Date.parse(b.startedIso))
}

// ── Reading a record once ──
//
// A project has a thousand records and one look at the index asks for all of
// them several times over. What was read is kept while the file has the same
// time and size, so a second look reads only what changed, here or on another
// device. The records are shared between callers: nobody changes one in place.

const READS_AT_ONCE = 24

interface StampedFile {
  name: string
  /** Null where the platform cannot tell when a file changed: it is then read every time. */
  stamp: string | null
}

interface Kept { stamp: string | null; digest: ProjectSessionDigest | null }
const alreadyRead = new WeakMap<VaultFS, Map<string, Kept>>()

/** The records in a folder. A missing folder is "none yet", as for a project without an AI session. */
async function stampedFilesIn(fs: VaultFS, dir: string): Promise<StampedFile[]> {
  const isRecord = ({ name }: { name: string }) => name.endsWith('.md')
  try {
    if (fs.listFileStats) return (await fs.listFileStats(dir)).map(({ name, mtimeMs, size }) => ({ name, stamp: `${mtimeMs} ${size}` })).filter(isRecord)
  } catch {
    // Listed without times below.
  }
  try {
    return (await fs.list(dir)).files.map(name => ({ name, stamp: null })).filter(isRecord)
  } catch {
    return []
  }
}

/** Null for one that cannot be read: it must not blank the whole project's history. */
async function readStamped(fs: VaultFS, path: string, stamp: string | null): Promise<ProjectSessionDigest | null> {
  const kept = alreadyRead.get(fs) ?? new Map<string, Kept>()
  alreadyRead.set(fs, kept)
  const before = kept.get(path)
  if (stamp && before?.stamp === stamp) return before.digest
  try {
    const digest = parseProjectSessionDigestMarkdownBlock(await fs.read(path))
    // Not when it was written here meanwhile: what was read is then from before that.
    if (stamp && kept.get(path) === before) kept.set(path, { stamp, digest })
    return digest
  } catch {
    return null
  }
}

/** Written here: read again even if the clock and the size say it is the same. */
function forgetRead(fs: VaultFS, path: string): void {
  alreadyRead.get(fs)?.set(path, { stamp: null, digest: null })
}
