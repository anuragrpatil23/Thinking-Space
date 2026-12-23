// What a session that `thinkspc sessions` starts gets when the command does not
// say: `~/.thinking-space/sessions.json`, written by `thinkspc settings`. Empty
// is Claude Code's own. Not in the vault, which a page can write.

import * as fs from 'node:fs'
import * as path from 'node:path'
import { textKindBlock } from '../../../../electron/src/lego_blocks/settingValueBlock'

export interface SessionDefaultsBlock { model: string; compactAt: string }

/** What each may be, for the setting and for the command's own option. */
export const SESSION_DEFAULT_KINDS_BLOCK = {
  model: textKindBlock('the name of a model, as claude --model takes it, or empty for Claude Code\'s own default', 200, /^(?:[A-Za-z0-9][\w.:/[\]-]*)?$/),
  compactAt: textKindBlock('how full its context is when it compacts itself, 1 to 99 percent, or empty for Claude Code\'s own', 2, /^(?:[1-9]\d?)?$/),
}

export const sessionDefaultsPathBlock = (home: string): string => path.join(home, '.thinking-space', 'sessions.json')

/** Throws on a file that cannot be read as it was meant: a session must not start on another model without a word. */
export function readSessionDefaultsBlock(home: string): SessionDefaultsBlock {
  const file = sessionDefaultsPathBlock(home)
  let raw: string
  try { raw = fs.readFileSync(file, 'utf-8') } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { model: '', compactAt: '' }
    throw error
  }
  try {
    const { model = '', compactAt = '' } = JSON.parse(raw) as Partial<SessionDefaultsBlock>
    for (const [kind, value] of [[SESSION_DEFAULT_KINDS_BLOCK.model, model], [SESSION_DEFAULT_KINDS_BLOCK.compactAt, compactAt]] as const) {
      if (kind.type !== 'text' || typeof value !== 'string') throw new Error('not words')
      kind.check(value)
    }
    return { model, compactAt }
  } catch { throw new Error(`${file} cannot be read. Set it again: thinkspc settings list sessions.`) }
}
