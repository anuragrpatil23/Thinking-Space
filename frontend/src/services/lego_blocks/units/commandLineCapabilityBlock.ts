import { isDrawingCapabilityBlock, runDrawingCapabilityBlock, type DrawingCapabilityName } from './drawingCapabilityBlock'
import { isSessionsCapabilityBlock, runSessionsCapabilityBlock, type SessionsCapabilityName } from './sessionsCapabilityBlock'
import { isSettingsCapabilityBlock, runSettingsCapabilityBlock, type SettingsCapabilityName } from './settingsCapabilityBlock'
import { isTabCapabilityBlock, runTabCapabilityBlock } from './tabCommandBlock'

// The capabilities only `thinkspc` can carry out. Each group is a port that the
// command line plugs its tools into; in the app it is empty and refuses.

type CommandLineCapabilityName = DrawingCapabilityName | SessionsCapabilityName | SettingsCapabilityName

export const isCommandLineCapabilityBlock = (name: string): name is CommandLineCapabilityName =>
  isDrawingCapabilityBlock(name) || isSessionsCapabilityBlock(name) || isSettingsCapabilityBlock(name) || isTabCapabilityBlock(name)

export function runCommandLineCapabilityBlock(name: CommandLineCapabilityName, input: unknown): Promise<unknown> {
  if (isTabCapabilityBlock(name)) return runTabCapabilityBlock(name, input)
  if (isSettingsCapabilityBlock(name)) return runSettingsCapabilityBlock(name, input)
  if (isSessionsCapabilityBlock(name)) return runSessionsCapabilityBlock(name, input)
  return runDrawingCapabilityBlock(name, input)
}
