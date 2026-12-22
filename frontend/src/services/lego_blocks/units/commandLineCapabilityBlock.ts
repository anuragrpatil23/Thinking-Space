import { isDrawingCapabilityBlock, runDrawingCapabilityBlock, type DrawingCapabilityName } from './drawingCapabilityBlock'
import { isThreadsCapabilityBlock, runThreadsCapabilityBlock, type ThreadsCapabilityName } from './threadsCapabilityBlock'

// The capabilities only `thinkspc` can carry out. Each group is a port that the
// command line plugs its tools into; in the app it is empty and refuses.

export const isCommandLineCapabilityBlock = (name: string): name is DrawingCapabilityName | ThreadsCapabilityName =>
  isDrawingCapabilityBlock(name) || isThreadsCapabilityBlock(name)

export const runCommandLineCapabilityBlock = (name: DrawingCapabilityName | ThreadsCapabilityName, input: unknown): Promise<unknown> =>
  (isThreadsCapabilityBlock(name) ? runThreadsCapabilityBlock(name, input) : runDrawingCapabilityBlock(name, input))
