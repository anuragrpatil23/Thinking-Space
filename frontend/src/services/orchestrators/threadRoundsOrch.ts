import { plainLinkedErrorBlock } from '@/services/lego_blocks/units/linkedDocumentPathBlock'
import { THREAD_ROUNDS_FOLDER_BLOCK, readThreadRoundBlock, threadRoundIdsBlock, threadRoundTimeBlock, threadRoundTopicBlock, type ThreadRoundBlock, type ThreadRoundFileBlock } from '@/services/lego_blocks/units/threadRoundBlock'
import { describeLinkedCodePathOrch, readLinkedCodeDataOrch, readLinkedCodeImageOrch, watchLinkedCodeFolderOrch } from '@/services/orchestrators/linkedFoldersOrch'

// What sessions showed the person about a topic, kept by a hook (`thinkspc threads round`) in this
// computer's copy of the threads repository. The page reads it as any linked code folder, with
// that door's checks and no door of its own: the person linked the folder once, in Settings.

interface ThreadsFolder { id: string; path: string; hasRounds: boolean }

/** The repository in the Threads settings, `owner/name`, and whether a copy of it is linked. Null where linked folders are not offered or no repository is chosen. */
export async function threadsFolderStandingOrch(): Promise<{ repo: string; isLinked: boolean } | null> {
  const api = window.electronAPI
  if (!api?.threadsSettingsRead || !api.linkedFoldersList || !api.linkedFoldersCodeRemotes) return null
  const { repo } = await api.threadsSettingsRead()
  if (!repo) return null
  const remotes = await api.linkedFoldersCodeRemotes()
  return { repo, isLinked: remotes.some(remote => `${remote.owner}/${remote.repo}`.toLowerCase() === repo.toLowerCase()) }
}

/**
 * The linked folder itself. The app says which repositories are linked and not which folder each
 * one is, so it is known by its name, or, renamed, by being the only one that holds rounds.
 */
async function threadsFolder(): Promise<ThreadsFolder | null> {
  const standing = await threadsFolderStandingOrch()
  if (!standing?.isLinked) return null
  const name = standing.repo.split('/')[1].toLowerCase()
  const folders = (await window.electronAPI!.linkedFoldersList!()).filter(({ kind, available }) => kind === 'code' && available)
  const found = await Promise.all(folders.map(async ({ id, path }) => ({
    id, path, isNamed: path.split(/[\\/]/).pop()?.toLowerCase() === name,
    hasRounds: await describeLinkedCodePathOrch(id, THREAD_ROUNDS_FOLDER_BLOCK).then(entry => entry.type === 'folder', () => false),
  })))
  const named = found.filter(({ isNamed }) => isNamed)
  const [only, ...others] = named.length > 0 ? named : found.filter(({ hasRounds }) => hasRounds)
  return only && others.length === 0 ? only : null
}

/** Several pieces ask at the same moment: one look answers them. */
let looking: Promise<ThreadsFolder | null> | null = null
const folderNow = (): Promise<ThreadsFolder | null> => (looking ??= threadsFolder().finally(() => { looking = null }))

const placeOf = (topic: number, name: string): string => `${THREAD_ROUNDS_FOLDER_BLOCK}/${topic}/${name}`
const namesIn = (id: string, topic: number): Promise<string[]> =>
  describeLinkedCodePathOrch(id, `${THREAD_ROUNDS_FOLDER_BLOCK}/${topic}`).then(entry => (entry.type === 'folder' ? entry.files.map(({ name }) => name) : []), () => [])

export const canSeeThreadRoundsOrch = (): boolean => Boolean(window.electronAPI?.threadsSettingsRead && window.electronAPI.linkedFoldersCodeRemotes)

/** Oldest first. One that cannot be read is left out: the door refuses a file that looks as if it holds a key. */
export async function listThreadRoundsOrch(topic: number): Promise<ThreadRoundBlock[]> {
  const folder = await folderNow()
  if (!folder?.hasRounds) return []
  const ids = threadRoundIdsBlock(await namesIn(folder.id, topic))
  const rounds = await Promise.all(ids.map(id => readLinkedCodeDataOrch(folder.id, placeOf(topic, `${id}.json`)).then(text => readThreadRoundBlock(id, text), () => null)))
  return rounds.filter(round => round !== null)
}

/** When each topic had its latest one. */
export async function latestThreadRoundsOrch(): Promise<Record<number, string>> {
  const folder = await folderNow()
  if (!folder?.hasRounds) return {}
  const top = await describeLinkedCodePathOrch(folder.id, THREAD_ROUNDS_FOLDER_BLOCK)
  const topics = top.type === 'folder' ? top.folders.flatMap(name => threadRoundTopicBlock(name) ?? []) : []
  const latest = await Promise.all(topics.map(async topic => [topic, threadRoundIdsBlock(await namesIn(folder.id, topic)).pop()] as const))
  return Object.fromEntries(latest.flatMap(([topic, id]) => (id ? [[topic, threadRoundTimeBlock(id)]] : [])))
}

/** Calls `onChange` when a round is written. No timer: the folder is watched. Returns the stop function. */
export function watchThreadRoundsOrch(onChange: () => void): () => void {
  let stop: (() => void) | null = null
  let isStopped = false
  void folderNow().then((folder) => {
    if (folder && !isStopped) stop = watchLinkedCodeFolderOrch(folder.id, folder.hasRounds ? THREAD_ROUNDS_FOLDER_BLOCK : '', onChange)
  }).catch(() => undefined)
  return () => { isStopped = true; stop?.() }
}

async function placeInFolder(topic: number, file: ThreadRoundFileBlock): Promise<{ folder: ThreadsFolder; place: string }> {
  const folder = await folderNow()
  if (!folder || file.kept === null) throw new Error('That file is not on this Mac.')
  return { folder, place: placeOf(topic, file.kept) }
}

/** A picture, as an address for an `<img>`. */
export async function readThreadRoundPictureOrch(topic: number, file: ThreadRoundFileBlock): Promise<string> {
  const { folder, place } = await placeInFolder(topic, file)
  return `data:image/${place.split('.').pop()!.replace('jpg', 'jpeg')};base64,${await readLinkedCodeImageOrch(folder.id, place)}`
}

/** A page's HTML, to be shown as a still picture (`OpeningPageBlock`), never run. */
export async function readThreadRoundPageOrch(topic: number, file: ThreadRoundFileBlock): Promise<string> {
  const { folder, place } = await placeInFolder(topic, file)
  return readLinkedCodeDataOrch(folder.id, place)
}

/** Where a file is, for the person to open it themselves. */
export async function threadRoundPathOrch(topic: number, file: ThreadRoundFileBlock): Promise<string> {
  const { folder, place } = await placeInFolder(topic, file)
  return `${folder.path}/${place}`
}

/**
 * Has the person pick the copy of the threads repository in the system's own dialog. False when they
 * picked nothing. A folder that is another repository's is let go again, with the reason.
 */
export async function linkThreadsFolderOrch(): Promise<boolean> {
  const api = window.electronAPI
  if (!api?.linkedFoldersAdd || !api.linkedFoldersList || !api.linkedFoldersRemove) throw new Error('Folders can be linked in the desktop app only.')
  try {
    const before = new Set((await api.linkedFoldersList()).map(({ id }) => id))
    const added = (await api.linkedFoldersAdd('code')).filter(({ id }) => !before.has(id))
    const standing = await threadsFolderStandingOrch()
    if (standing?.isLinked) return true
    for (const { id } of added) await api.linkedFoldersRemove(id)
    if (added.length > 0) throw new Error(`That folder is not a copy of ${standing?.repo ?? 'the Threads repo'}, so it was not linked.`)
    return false
  } catch (error) { throw plainLinkedErrorBlock(error) }
}
