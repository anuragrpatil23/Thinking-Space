import { getConfig } from '@testing-library/react'
import { untilBlock } from './untilBlock'

/**
 * untilBlock for something React draws by itself, later: a part loaded when it is first opened, a
 * long list read in slices. `waitFor` gives up after a second, which on a busy Mac is over before
 * the drawing has had its turn; this has no limit but the test's.
 */
export const untilDrawnBlock = <T>(check: () => T): Promise<T> => getConfig().asyncWrapper(() => untilBlock(check)) as Promise<T>
