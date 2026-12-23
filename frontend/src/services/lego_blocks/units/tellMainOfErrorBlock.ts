import { rawConsoleDebugBlock } from '@/services/lego_blocks/units/consoleNoiseFilterBlock'
import type { DebugLogEntryBlock } from '@/services/lego_blocks/units/debugLogBlock'

/** The same words in electron/src/lego_blocks/problemsBlock.ts, which listens for them; tests/problems.test.ts holds the two together. */
export const TOLD_ERROR_BLOCK = '[error for the log] '

/**
 * An error the app caught itself, for the log on this Mac. The main process hears every error the
 * console prints, but the console says of an uncaught one only its message; this line brings where
 * it was. A debug line shows nowhere unless asked for, and nothing else listens to it. Only in the
 * desktop app: elsewhere nobody writes a log.
 */
export function tellMainOfErrorBlock(entry: Pick<DebugLogEntryBlock, 'level' | 'source' | 'message' | 'stack'>): void {
  if (entry.level !== 'error' || entry.source === 'console' || !window.electronAPI?.isElectron) return
  rawConsoleDebugBlock(TOLD_ERROR_BLOCK + JSON.stringify({ message: entry.message.slice(0, 5000), stack: entry.stack?.slice(0, 10_000) }))
}
