// The rounds of a topic on disk, for the command that writes them (threadRoundsCommand.ts) and for
// `threads read`. Their form is threadRoundBlock.ts; where they are is threadRoundsPlace.ts.

import * as fs from 'node:fs/promises'
import * as path from 'node:path'
import {
  MOST_ROUND_FILES_BLOCK, keptRoundNameBlock, readThreadRoundBlock, threadRoundIdBlock, threadRoundIdsBlock, threadRoundKindBlock, threadRoundTopicBlock,
  type ThreadRoundBlock,
} from '../../src/services/lego_blocks/units/threadRoundBlock'

export interface NewThreadRound { key: string; at: string; by: string; says: string; paths: string[] }

const MAX_FILE = 20 * 1024 * 1024

/** `mayWrite` is asked before a file is written, and throws when it may not be. */
export function createThreadRoundsStore(root: string, mayWrite: (files: string[]) => Promise<void> = async () => undefined) {
  const folderOf = (topic: number) => path.join(root, String(topic))
  const read = async (topic: number, id: string): Promise<ThreadRoundBlock | null> =>
    readThreadRoundBlock(id, await fs.readFile(path.join(folderOf(topic), `${id}.json`), 'utf-8').catch(() => ''))
  const idsIn = async (topic: number): Promise<string[]> => threadRoundIdsBlock(await fs.readdir(folderOf(topic)).catch(() => []))
  const topics = async (): Promise<number[]> => (await fs.readdir(root).catch(() => [])).flatMap(name => threadRoundTopicBlock(name) ?? [])
  const list = async (topic: number): Promise<ThreadRoundBlock[]> => (await Promise.all((await idsIn(topic)).map(id => read(topic, id)))).filter(round => round !== null)

  async function write(file: string, value: unknown): Promise<void> {
    const temp = `${file}.${process.pid}.tmp`
    await fs.writeFile(temp, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 })
    await fs.rename(temp, file)
  }
  /** Changes what stands in a round's file, and nothing else in it. */
  async function change(topic: number, id: string, part: (data: { files: object[] }) => object): Promise<void> {
    const file = path.join(folderOf(topic), `${id}.json`)
    await mayWrite([file])
    const data = JSON.parse(await fs.readFile(file, 'utf-8')) as { files: object[] }
    await write(file, { ...data, ...part(data) })
  }

  return {
    folderOf,
    list,

    /** Which topic has the round of this call; null when none has. */
    async topicWith(key: string): Promise<number | null> {
      for (const topic of await topics()) if ((await idsIn(topic)).some(id => id.endsWith(`-${key}`))) return topic
      return null
    },

    /** Copies what was shown, since the place it was shown from is cleared. A file that is gone, a link, or a kind that cannot be shown keeps its name only. */
    async add(topic: number, round: NewThreadRound): Promise<void> {
      const id = threadRoundIdBlock(round.at, round.key)
      const folder = folderOf(topic)
      const shown = round.paths.slice(0, MOST_ROUND_FILES_BLOCK).map((from, index) => ({ from, kept: threadRoundKindBlock(from) === 'other' ? null : keptRoundNameBlock(id, index, from) }))
      if (threadRoundTopicBlock(String(topic)) === null || threadRoundIdsBlock([`${id}.json`]).length === 0) throw new Error('That round is not valid.')
      await mayWrite([`${id}.json`, ...shown.flatMap(({ kept }) => kept ?? [])].map(name => path.join(folder, name)))
      await fs.mkdir(folder, { recursive: true, mode: 0o700 })
      const files: Array<{ name: string; kept: string | null }> = []
      for (const { from, kept } of shown) {
        const stat = kept === null ? null : await fs.lstat(from).catch(() => null)
        const isKept = kept !== null && Boolean(stat?.isFile() && stat.size > 0 && stat.size <= MAX_FILE)
          && await fs.copyFile(from, path.join(folder, kept)).then(() => fs.chmod(path.join(folder, kept), 0o600)).then(() => true, () => false)
        files.push({ name: path.basename(from), kept: isKept ? kept : null })
      }
      // Last, so that a round that is listed has its files.
      await write(path.join(folder, `${id}.json`), { at: round.at, by: round.by, says: round.says, files, answer: null })
    },

    async answer(topic: number, key: string, answer: { at: string; text: string }): Promise<void> {
      const id = (await idsIn(topic)).find(entry => entry.endsWith(`-${key}`))
      if (id) await change(topic, id, () => ({ answer }))
    },

    /** The topics that still have pictures or pages. */
    async topicsWithFiles(): Promise<number[]> {
      const all = await Promise.all((await topics()).map(async topic => ({ topic, rounds: await list(topic) })))
      return all.filter(({ rounds }) => rounds.some(({ files }) => files.some(({ kept }) => kept))).map(({ topic }) => topic)
    },

    /** Gives a topic's pictures and pages to `remove`; its words stay, with the files' names. */
    async clearFiles(topic: number, remove: (files: string[]) => Promise<void>): Promise<void> {
      for (const { id, files } of await list(topic)) {
        const kept = files.flatMap(file => (file.kept ? [path.join(folderOf(topic), file.kept)] : []))
        if (kept.length === 0) continue
        const isThere = await Promise.all(kept.map(place => fs.lstat(place).then(() => true, () => false)))
        const there = kept.filter((_, index) => isThere[index])
        if (there.length > 0) await remove(there)
        await change(topic, id, data => ({ files: data.files.map(entry => ({ ...entry, kept: null })) }))
      }
    },
  }
}
