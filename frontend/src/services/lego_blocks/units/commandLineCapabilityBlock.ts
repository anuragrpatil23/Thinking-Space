import { isDrawingCapabilityBlock, runDrawingCapabilityBlock, type DrawingCapabilityName } from './drawingCapabilityBlock'
import { isSettingsCapabilityBlock, runSettingsCapabilityBlock, type SettingsCapabilityName } from './settingsCapabilityBlock'
import { isThreadsCapabilityBlock, runThreadsCapabilityBlock, type ThreadsCapabilityName } from './threadsCapabilityBlock'

// The capabilities only `thinkspc` can carry out. Each group is a port that the
// command line plugs its tools into; in the app it is empty and refuses.

type CommandLineCapabilityName = DrawingCapabilityName | SettingsCapabilityName | ThreadsCapabilityName

export const isCommandLineCapabilityBlock = (name: string): name is CommandLineCapabilityName =>
  isDrawingCapabilityBlock(name) || isSettingsCapabilityBlock(name) || isThreadsCapabilityBlock(name)

export const runCommandLineCapabilityBlock = (name: CommandLineCapabilityName, input: unknown): Promise<unknown> =>
  (isThreadsCapabilityBlock(name) ? runThreadsCapabilityBlock(name, input) : isSettingsCapabilityBlock(name) ? runSettingsCapabilityBlock(name, input) : runDrawingCapabilityBlock(name, input))
