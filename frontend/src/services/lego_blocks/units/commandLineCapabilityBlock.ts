import { isDrawingCapabilityBlock, runDrawingCapabilityBlock, type DrawingCapabilityName } from './drawingCapabilityBlock'
import { isSettingsCapabilityBlock, runSettingsCapabilityBlock, type SettingsCapabilityName } from './settingsCapabilityBlock'
import { isTabCapabilityBlock, runTabCapabilityBlock } from './tabCommandBlock'

// The capabilities only `thinkspc` can carry out. Each group is a port that the
// command line plugs its tools into; in the app it is empty and refuses.

type CommandLineCapabilityName = DrawingCapabilityName | SettingsCapabilityName

export const isCommandLineCapabilityBlock = (name: string): name is CommandLineCapabilityName =>
  isDrawingCapabilityBlock(name) || isSettingsCapabilityBlock(name) || isTabCapabilityBlock(name)

export function runCommandLineCapabilityBlock(name: CommandLineCapabilityName, input: unknown): Promise<unknown> {
  if (isTabCapabilityBlock(name)) return runTabCapabilityBlock(name, input)
  if (isSettingsCapabilityBlock(name)) return runSettingsCapabilityBlock(name, input)
  return runDrawingCapabilityBlock(name, input)
}
