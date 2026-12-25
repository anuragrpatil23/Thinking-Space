import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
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
import { changeFileBlock } from '@/services/lego_blocks/integrations/changeFileBlock'
import { readIfThereBlock } from '@/services/lego_blocks/integrations/readIfThereBlock'
import { readOnceBlock, type ReadFolderBlock } from '@/services/lego_blocks/integrations/readOnceBlock'
import { getVaultWriteAiActivityEnabled } from '@/services/lego_blocks/units/vaultWritePrefsBlock'

const digestFiles = readOnceBlock(parseProjectSessionDigestMarkdownBlock)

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
  const text = await readIfThereBlock(fs, relPath)
  return text === null ? null : parseProjectSessionDigestMarkdownBlock(text)
}

/** For showing: null for any reason, so nobody is asked why. Most sittings have no digest at a start, and being sure of it took three requests each. */
const readFromVault = async (projectId: string, sessionId: string): Promise<ProjectSessionDigest | null> => {
  try {
    return parseProjectSessionDigestMarkdownBlock(await getVaultFS().read(sessionDigestVaultRelPathBlock(projectId, sessionId)))
  } catch {
    return null
  }
}

/** The lines on the file as it is at that moment stay on it. */
async function writeToVault(digest: ProjectSessionDigest): Promise<void> {
  if (!(await getVaultWriteAiActivityEnabled())) return
  const relPath = sessionDigestVaultRelPathBlock(digest.projectId, digest.sessionId)
  try {
    await changeFileBlock(relPath, (text) => {
      const filed = text === null ? null : parseProjectSessionDigestMarkdownBlock(text)
      return stringifyProjectSessionDigestMarkdownBlock(filed ? { ...digest, undertaking: filed.undertaking } : digest)
    })
    digestFiles.forget(getVaultFS(), relPath)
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

/** This device's copy of a record that is no longer there says nothing from now on: it would be written to the file again. */
async function forgetInCache(digest: ProjectSessionDigest, projectId: string): Promise<void> {
  if (!intelligenceCacheAvailableBlock()) return
  await writeIntelligenceCacheBlock({
    taskId: AI_ACTIVITY_SESSION_DIGEST_CACHE_TASK_ID,
    cacheKey: sessionDigestCacheKeyBlock(projectId, digest.sessionId),
    providerId: 'ai-activity-session-digest',
    model: digest.model || 'unknown',
    generatedAt: digest.generatedAt,
    valueJson: 'null',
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
  } catch (error) {
    // There and out of reach is not the same as none yet.
    if (await fs.exists(SESSIONS_ROOT).catch(() => true)) throw error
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
  const known = await readBeforeWriting(projectId, sessionId) ?? await readFromCache(projectId, sessionId)
  if (!known) return null
  let next: ProjectSessionDigest = { ...known, undertaking }

  // Writes the vault file DIRECTLY, deliberately bypassing
  // `getVaultWriteAiActivityEnabled`. That preference governs whether *derived*
  // AI-activity records get mirrored into the vault — a reasonable thing to
  // decline, because they can always be regenerated. An assignment cannot. It
  // is a human judgment with no other source, so honouring the mirror
  // preference here would silently discard the one field in this record that
  // nothing can reconstruct.
  // The index is read from the file, so a write that fails is said out loud: the
  // person would otherwise read "Filed" about something that did not happen.
  const relPath = sessionDigestVaultRelPathBlock(projectId, sessionId)
  await changeFileBlock(relPath, (text) => {
    next = { ...((text === null ? null : parseProjectSessionDigestMarkdownBlock(text)) ?? known), undertaking }
    return stringifyProjectSessionDigestMarkdownBlock(next)
  })
  digestFiles.forget(getVaultFS(), relPath)
  await writeToCache(next)
  return next
}

/**
 * Put a session's record under another project: one record, in one place. The new file is written and
 * read back before the old one goes, and `takeAway` moves that to the Trash. Throws, with the old one
 * where it was, when any of it is not certain; done again, it goes on from there.
 */
export async function moveProjectSessionDigestBlock(
  fromProjectId: string,
  sessionId: string,
  toProjectId: string,
  takeAway: (relPath: string) => Promise<unknown>,
): Promise<void> {
  const from = sessionDigestVaultRelPathBlock(fromProjectId, sessionId)
  const to = sessionDigestVaultRelPathBlock(toProjectId, sessionId)
  // By the files: two spellings of a project can name one folder.
  if (from === to) throw new Error(`This session is under ${toProjectId} already.`)
  const fs = getVaultFS()
  const text = await readIfThereBlock(fs, from)
  const known = text === null ? await readFromCache(fromProjectId, sessionId) : parseProjectSessionDigestMarkdownBlock(text)
  if (!known) throw new Error(`Session not found: ${sessionId}`)

  let written = ''
  let next = { ...known, projectId: toProjectId }
  // Written whatever the preference for mirroring says, as an assignment is: the person asked for it.
  await changeFileBlock(to, (now) => {
    const filed = now === null ? null : parseProjectSessionDigestMarkdownBlock(now)
    next = { ...known, projectId: toProjectId, undertaking: [...new Set([...(filed?.undertaking ?? []), ...known.undertaking])] }
    written = stringifyProjectSessionDigestMarkdownBlock(next)
    return written
  })
  digestFiles.forget(fs, to)
  if (await readIfThereBlock(fs, to) !== written) throw new Error('The record under the new project could not be read back, so the old one was left.')
  await writeToCache(next)

  if (text !== null) {
    if (await readIfThereBlock(fs, from) !== text) throw new Error('The old record was changed meanwhile, so it was left. Move the session again.')
    await takeAway(from)
    digestFiles.forget(fs, from)
  }
  await forgetInCache(known, fromProjectId)
}

/**
 * Every stored session digest for a project.
 *
 * Reads the vault directory rather than the cache because this is the path the
 * organizer and the range composer use, and they must see records written on
 * another device. Missing directory reads as "no digests yet", not an error —
 * a project the user has never opened an AI session in is the normal case.
 */
export async function readProjectSessionDigestsBlock(
  projectId: string,
): Promise<ReadFolderBlock<ProjectSessionDigest>> {
  const fs = getVaultFS()
  if (!fs) return { values: [], unread: [] }
  const dir = sessionDigestProjectDirBlock(projectId)
  const { values, unread } = await digestFiles.folder(fs, dir, '.md')
  return { values: values.sort((a, b) => Date.parse(a.startedIso) - Date.parse(b.startedIso)), unread }
}

/** Those that can be read; for who can do without the rest. */
export const listProjectSessionDigestsBlock = async (projectId: string): Promise<ProjectSessionDigest[]> =>
  (await readProjectSessionDigestsBlock(projectId)).values
