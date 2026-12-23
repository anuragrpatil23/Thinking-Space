import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { parseTaskMarkdownBlock, type Task } from '@/services/lego_blocks/units/aiActivityTaskBlock'

// Reads the old organizer's tasks, and creates new ones. They live beside the
// project, under its vault path — `<projectRoot>/thinking-organizer/epics/` —
// not in `ai-activity/`, because they are Anurag's hand-written records, the
// other half of the loop.
//
// This used to be read-only, on the reasoning that the seam should never edit
// the hand-written half. Creating is not editing: the index could show 325
// authored records and offer no way to author the 326th, so the one surface
// built for reading this corpus was the one place you could not add to it. The
// line still holds for *existing* records — nothing here rewrites a file
// Anurag or the CLI already wrote, and `createTaskFileBlock` refuses a path
// that exists rather than overwriting it.

/**
 * Which directory a project's authored records live in.
 *
 * `epics` is the default because F9 — the only project this read when it was
 * written — files them there. Thinking Space files 325 of them under `tasks/`
 * and keeps a stale `epics/` holding DEV-era work items, so a hardcoded `epics`
 * pointed the pane at the wrong corpus rather than at nothing, which is the
 * harder failure to notice.
 */
export const DEFAULT_TASK_DIR_BLOCK = 'epics'

export function taskDirBlock(projectRoot: string, dir: string = DEFAULT_TASK_DIR_BLOCK): string {
  return `${projectRoot.replace(/\/+$/, '')}/thinking-organizer/${dir.replace(/^\/+|\/+$/g, '')}`
}

export async function listTasksBlock(
  projectRoot: string,
  dirName: string = DEFAULT_TASK_DIR_BLOCK,
): Promise<Task[]> {
  const fs = getVaultFS()
  const dir = taskDirBlock(projectRoot, dirName)
  let names: string[] = []
  try {
    names = (await fs.list(dir)).files.filter(name => name.endsWith('.md'))
  } catch {
    return []
  }
  const out: Task[] = []
  for (const name of names) {
    try {
      const task = parseTaskMarkdownBlock(await fs.read(`${dir}/${name}`))
      if (task) out.push(task)
    } catch {
      // A half-finished hand edit skips, never breaks the list.
    }
  }
  return out
}
