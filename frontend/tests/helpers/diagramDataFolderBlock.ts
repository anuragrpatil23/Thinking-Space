// Where a model's or a run's files are, for tests that read the real ones.
//
// Diagram data lives outside the vault (2026-12-09). A folder's own page, the
// one named after the folder, says where with the line sfresearch pages use:
// `code: "<repo>:<path inside the repo>"`. The app finds the repo among its
// linked code folders; a test finds it beside this repo, where the repos are
// checked out. A folder with no such line holds its files itself.
import { existsSync, readFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

// this file is <repos>/<this repo>/frontend/tests/helpers/<file>
const REPOS = dirname(dirname(dirname(dirname(dirname(fileURLToPath(import.meta.url))))))

/** The folder the files of this vault folder are really in; the vault folder itself when its page names no code. */
export function diagramDataFolderBlock(vaultFolder: string): string {
  const page = join(vaultFolder, `${basename(vaultFolder)}.md`)
  if (!existsSync(page)) return vaultFolder
  const text = readFileSync(page, 'utf8')
  const front = text.startsWith('---\n') ? text.slice(4).split('\n---', 1)[0] : ''
  const line = /^code:\s*["']?([^"'\n:]+):([^"'\n]+)["']?\s*$/m.exec(front)
  return line ? join(REPOS, line[1].trim(), line[2].trim()) : vaultFolder
}
