// "Auto-commit and push" (Settings, Folder and sync): twice a day the open folder commits what changed and
// pushes the branch it is on. Only a plain push: nothing is forced, pulled, or sent to another remote.
import { changeFileBlock } from '@/services/lego_blocks/integrations/changeFileBlock'
import { changeAutoCommitBlock, onAutoCommitChangeBlock, readAutoCommitBlock, type AutoCommitStateBlock } from '@/services/lego_blocks/integrations/autoCommitStateBlock'
import { getVaultFS, type VaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { readIfThereBlock } from '@/services/lego_blocks/integrations/readIfThereBlock'
import { isAppAtWorkBlock } from '@/services/lego_blocks/units/appAtWorkBlock'
import {
  HIDDEN_SECRET_NAMES_BLOCK, addGitignoreLineBlock, autoCommitTimesBlock, isKeptOutBlock, isNoConnectionBlock, parseGitChangesBlock,
  plainSnapshotMessageBlock, pushProblemBlock, quietNeededBlock, whyHeldBlock, type GitChangeBlock, type HeldFileBlock,
} from '@/services/lego_blocks/units/autoCommitRulesBlock'
import { snapshotMessageContract } from '@/services/lego_blocks/units/intelligence/contracts/snapshotMessageContractBlock'
import { gitCommitAllOrch, gitPushOrch, readGitChangesOrch } from '@/services/orchestrators/gitSyncToolsOrch'
import { runContract } from '@/services/orchestrators/intelligenceOrch'

/** Between two looks while another git, or somebody in the app, is at work. */
const LOOK_AGAIN_MS = 60_000
/** No connection: the push alone is tried again. */
const PUSH_AGAIN_MS = 30 * 60_000
const MESSAGE_MS = 20_000
/** A lock git left behind when it was ended: nobody is still at work with it. */
const OLD_LOCK_MS = 60 * 60_000

type LookBlock =
  | { say: 'wait'; ms: number }
  | { say: 'problem'; text: string }
  | { say: 'held'; files: HeldFileBlock[] }
  | { say: 'go'; changes: GitChangeBlock[] }

/** Whether this folder is the top of a repository of its own. A folder inside another one is not: its commits would be that one's. */
export const hasOwnRepositoryOrch = (fs: VaultFS = getVaultFS()): Promise<boolean> => fs.exists('.git/HEAD')

/** Every file in a folder git only names as a whole. One with a repository of its own is git's to leave alone. */
async function filesUnder(fs: VaultFS, folder: string): Promise<{ path: string; bytes: number; savedAt: number }[]> {
  if (await fs.exists(`${folder}/.git`)) return []
  const { files, folders } = await fs.list(folder)
  const found: { path: string; bytes: number; savedAt: number }[] = []
  const hidden = await Promise.all(HIDDEN_SECRET_NAMES_BLOCK.map(async name => (await fs.exists(`${folder}/${name}`) ? [name] : [])))
  for (const name of [...files, ...hidden.flat()]) found.push(...await fileAt(fs, `${folder}/${name.split('/').pop()}`))
  for (const name of folders) {
    const path = `${folder}/${name.split('/').pop()}`
    // Git keeps a link as a link, and one can lead back to where it stands
    if (!(await fs.stat(path)).isLink) found.push(...await filesUnder(fs, path))
  }
  return found
}

/** None when it went away in between. */
async function fileAt(fs: VaultFS, path: string): Promise<{ path: string; bytes: number; savedAt: number }[]> {
  const stat = await fs.stat(path).catch(() => null)
  return stat && !stat.isDirectory ? [{ path, bytes: stat.size, savedAt: stat.mtime * 1000 }] : []
}

/** Which of the new files are held back, and when any of what changed was last saved. */
async function readFiles(vaultRoot: string, fs: VaultFS, changes: GitChangeBlock[]): Promise<{ held: HeldFileBlock[]; savedAt: number }> {
  const { allowed } = readAutoCommitBlock(vaultRoot)
  const gitignore = await readIfThereBlock(fs, '.gitignore') ?? ''
  const held: HeldFileBlock[] = []
  let savedAt = 0
  for (const change of changes) {
    if (change.isGone) continue
    for (const { path, bytes, savedAt: at } of change.isFolder ? await filesUnder(fs, change.path) : await fileAt(fs, change.path)) {
      savedAt = Math.max(savedAt, at)
      const why = change.isNew && !allowed.includes(path) ? whyHeldBlock(path, bytes) : null
      // Git names a file by itself only when nothing keeps it out; in a new folder that is asked here
      if (why && !(change.isFolder && isKeptOutBlock(gitignore, path))) held.push({ path, why, bytes, ...(change.isAdded ? { isAdded: true } : {}) })
    }
  }
  return { held, savedAt }
}

/** What stands in the way of any commit or push here, or null. */
async function problemOf(fs: VaultFS): Promise<string | null> {
  if (!(await hasOwnRepositoryOrch(fs))) return 'Not pushed: this folder is not a git repository of its own'
  if (!(await fs.read('.git/HEAD')).startsWith('ref: refs/heads/')) return 'Not pushed: git is not on a branch'
  for (const sign of ['MERGE_HEAD', 'rebase-merge', 'rebase-apply', 'CHERRY_PICK_HEAD', 'REVERT_HEAD']) {
    if (await fs.exists(`.git/${sign}`)) return 'Not pushed: a merge or rebase is not finished'
  }
  return null
}

/** Reads how things stand, and changes nothing. */
async function lookOrch(vaultRoot: string, fs: VaultFS, now: number): Promise<LookBlock> {
  const problem = await problemOf(fs)
  if (problem) return { say: 'problem', text: problem }
  if (await fs.exists('.git/index.lock')) {
    const [lock] = await fileAt(fs, '.git/index.lock')
    return lock && now - lock.savedAt > OLD_LOCK_MS
      ? { say: 'problem', text: 'Not pushed: git was cut off and left .git/index.lock behind' }
      : { say: 'wait', ms: LOOK_AGAIN_MS }
  }
  const changes = parseGitChangesBlock(await readGitChangesOrch(vaultRoot))
  if (changes.some(change => change.isClash)) return { say: 'problem', text: 'Not pushed: a file has two versions that are not joined yet' }

  const { held, savedAt } = await readFiles(vaultRoot, fs, changes)
  if (held.length > 0) return { say: 'held', files: held }
  // A date in the future (another computer's clock) must not hold it up for ever
  const quietFor = now - Math.min(savedAt, now)
  const needed = quietNeededBlock(now - (readAutoCommitBlock(vaultRoot).waitingSince ?? now))
  if (needed && quietFor < needed.quiet) return { say: 'wait', ms: Math.min(Math.max(needed.quiet - quietFor, needed.atLeast), needed.until) }
  return await isAppAtWorkBlock() ? { say: 'wait', ms: LOOK_AGAIN_MS } : { say: 'go', changes }
}

/** From names and counts only. A model that is slow, down or not there gives the plain words. */
async function messageOrch(changes: GitChangeBlock[], now: number): Promise<string> {
  const removed = changes.filter(change => change.isGone).length
  const added = changes.filter(change => change.isNew && !change.isGone).length
  const stop = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const tooLate = new Promise<null>((resolve) => { timer = setTimeout(() => { stop.abort(); resolve(null) }, MESSAGE_MS) })
  const input = { added, removed, changed: changes.length - added - removed, paths: changes.slice(0, 60).map(change => change.path) }
  const asked = runContract(snapshotMessageContract, input, { timeoutMs: MESSAGE_MS, signal: stop.signal }).catch(() => null)
  const answer = await Promise.race([asked, tooLate])
  clearTimeout(timer)
  return answer?.ok && typeof answer.value === 'string' ? answer.value : plainSnapshotMessageBlock(now)
}

class HeldError extends Error {
  constructor(readonly files: HeldFileBlock[]) { super('A new file is held back.') }
}

const textOf = (error: unknown) => (error instanceof Error ? error.message : String(error))

/** One snapshot. Gives how long to wait before it is worth another look, or null when it was seen to. */
export async function autoCommitOrch(vaultRoot: string, fs: VaultFS = getVaultFS(), now: number = Date.now()): Promise<number | null> {
  const seenTo = (change: Partial<AutoCommitStateBlock>) => {
    changeAutoCommitBlock(vaultRoot, { seenToAt: now, waitingSince: null, held: [], problem: null, pushAgainAt: null, ...change })
    return null
  }
  const wait = (ms: number) => {
    if (readAutoCommitBlock(vaultRoot).waitingSince === null) changeAutoCommitBlock(vaultRoot, { waitingSince: now })
    return ms
  }
  const startedAt = Date.now()
  const first = await lookOrch(vaultRoot, fs, now)
  if (first.say === 'wait') return wait(first.ms)
  if (first.say === 'problem') return seenTo({ problem: first.text })
  if (first.say === 'held') return seenTo({ held: first.files })
  if (first.changes.length > 0) {
    const message = await messageOrch(first.changes, now)
    // The model took its time: somebody may have come back to work
    const again = await lookOrch(vaultRoot, fs, now + Date.now() - startedAt)
    if (!readAutoCommitBlock(vaultRoot).isOn) return null
    if (again.say === 'wait') return wait(again.ms)
    if (again.say === 'problem') return seenTo({ problem: again.text })
    if (again.say === 'held') return seenTo({ held: again.files })
    try {
      await gitCommitAllOrch(message, vaultRoot, async (added) => {
        // Now git names each file, also a hidden one that the listing of its folder left out
        const { held } = await readFiles(vaultRoot, fs, parseGitChangesBlock(added))
        if (held.length > 0) throw new HeldError(held)
      })
    } catch (error) {
      if (error instanceof HeldError) return seenTo({ held: error.files })
      if (/index\.lock/.test(textOf(error))) return wait(LOOK_AGAIN_MS)
      // Somebody else's snapshot came first: nothing is left to commit, and that is well
      if ((await readGitChangesOrch(vaultRoot)).trim()) return seenTo({ problem: `Not committed: ${textOf(error).split('\n')[0].slice(0, 90)}` })
    }
  }
  return seenTo(await pushOrch(vaultRoot))
}

/** One push, and what it leaves to say. */
async function pushOrch(vaultRoot: string): Promise<Partial<AutoCommitStateBlock>> {
  try {
    const { finishedAt } = await gitPushOrch(vaultRoot)
    return { pushedAt: finishedAt, problem: null, pushAgainAt: null }
  } catch (error) {
    const said = textOf(error)
    return { problem: pushProblemBlock(said), pushAgainAt: isNoConnectionBlock(said) ? Date.now() + PUSH_AGAIN_MS : null }
  }
}

/** The push alone, for commits that found no connection. What was saved since waits for the next time. */
export async function pushAgainOrch(vaultRoot: string, fs: VaultFS = getVaultFS()): Promise<null> {
  const problem = await problemOf(fs)
  changeAutoCommitBlock(vaultRoot, problem ? { problem, pushAgainAt: null } : await pushOrch(vaultRoot))
  return null
}

/** The person said what to do with the first file that is held. With none left the snapshot is due at once. */
function settleHeld(vaultRoot: string, file: HeldFileBlock, change: { allowed?: string[] } = {}): void {
  const held = readAutoCommitBlock(vaultRoot).held.filter(one => one.path !== file.path)
  changeAutoCommitBlock(vaultRoot, { ...change, held, ...(held.length === 0 ? { seenToAt: 0 } : {}) })
}

export async function keepOffGithubOrch(vaultRoot: string, file: HeldFileBlock, fs: VaultFS = getVaultFS()): Promise<void> {
  await changeFileBlock('.gitignore', now => addGitignoreLineBlock(now, file.path), fs)
  settleHeld(vaultRoot, file)
}

export const sendAnywayOrch = (vaultRoot: string, file: HeldFileBlock): void =>
  settleHeld(vaultRoot, file, { allowed: [...readAutoCommitBlock(vaultRoot).allowed.filter(path => path !== file.path), file.path] })

/** Runs work in one window at a time; null when another has it. */
async function inOneWindow<T>(work: () => Promise<T>): Promise<T | null> {
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks
  return locks ? await locks.request('auto-commit', { ifAvailable: true }, lock => (lock ? work() : null)) as T | null : work()
}

/**
 * Sees to it while the app is open. One timer, set for the next of the two times or for when the folder may be
 * quiet; none at all while it is off. The window coming back to the front catches up on what a sleep skipped.
 */
export function startAutoCommitOrch(vaultRoot: string): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  let isRunning = false
  let isStopped = false
  let quietAt = 0
  const plan = () => {
    clearTimeout(timer)
    const { isOn, seenToAt, pushAgainAt } = readAutoCommitBlock(vaultRoot)
    if (isStopped || isRunning || !isOn) return
    const now = Date.now()
    const { last, next } = autoCommitTimesBlock(now)
    const at = Math.max(now, seenToAt < last ? quietAt : Math.min(next, pushAgainAt ?? next))
    timer = setTimeout(() => { void run() }, at - now)
  }
  const run = async () => {
    const { seenToAt, pushAgainAt } = readAutoCommitBlock(vaultRoot)
    const isDue = seenToAt < autoCommitTimesBlock(Date.now()).last
    if (isRunning || (!isDue && (pushAgainAt === null || pushAgainAt > Date.now()))) return plan()
    isRunning = true
    try {
      const wait = await inOneWindow(() => (isDue ? autoCommitOrch(vaultRoot) : pushAgainOrch(vaultRoot)))
      quietAt = Date.now() + (wait === null ? 60_000 : Math.max(wait, 1000))
    } catch (error) {
      console.warn('[autoCommit] could not look', error)
      changeAutoCommitBlock(vaultRoot, { seenToAt: Date.now(), waitingSince: null, pushAgainAt: null, problem: 'Not pushed: the folder could not be read' })
    } finally {
      isRunning = false
      plan()
    }
  }
  const stopListening = onAutoCommitChangeBlock(plan)
  window.addEventListener('focus', plan)
  document.addEventListener('visibilitychange', plan)
  plan()
  return () => {
    isStopped = true
    clearTimeout(timer)
    stopListening()
    window.removeEventListener('focus', plan)
    document.removeEventListener('visibilitychange', plan)
  }
}
