/**
 * The iPhone's steps back, as the pages say them. The shell holds a list of its own (PushNavigationCoordinator)
 * and only counts it; going to another place by a tab's card, the search or a link is no step, so the list then
 * still told of the place that was left. Each page that Back can close is an entry here, and the list is made
 * again from those of the place in front (useNativePushNavigationBlock).
 */
export interface NativeStepBlock {
  /** `false`, or a promise of it: the address stays as it is (a layer over the page closed, or work could not be saved). */
  onBack: () => void | false | Promise<void | false>
  /** Where Back leads. */
  route: string
  /** How many steps it stands for: a note three folders in is four. */
  count: () => number
  /** Its place is the one on screen, not one kept behind it. */
  isInFront: () => boolean
  /** The address of a page that lies over this place, and from which Back leads here. */
  under?: string
  /** The page under it was opened from here, past its own place's list: Back leads here, and that place's steps do not count. */
  alone?: boolean
}

const entries: NativeStepBlock[] = []
const listeners = new Set<() => void>()
/** Null until the shell has said it. */
let front: string | null = null

const tell = () => { for (const listener of [...listeners]) listener() }
const live = () => {
  const inFront = entries.filter(entry => (entry.under === undefined ? entry.isInFront() : front === null || front === entry.under))
  const alone = inFront.filter(entry => entry.alone)
  return alone.length > 0 ? alone.slice(-1) : inFront
}

export function addNativeStepBlock(entry: NativeStepBlock): () => void {
  entries.push(entry)
  tell()
  return () => {
    const at = entries.indexOf(entry)
    if (at >= 0) entries.splice(at, 1)
    tell()
  }
}

/** The one on top in the place in front. */
export function topNativeStepBlock(): NativeStepBlock | null {
  const now = live()
  return now[now.length - 1] ?? null
}

export function setNativeFrontBlock(pathname: string): void {
  if (front === pathname) return
  front = pathname
  tell()
}

/** The shell's list, as it should be: the last one is the page on screen. */
export function nativeStackBlock(pathname: string): string[] {
  return [...live().flatMap(entry => Array<string>(Math.max(0, entry.count())).fill(entry.route)), pathname]
}

/** Called when a step comes or goes, or another place comes to the front. */
export function onNativeStepsBlock(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
export const nativeStepsChangedBlock = tell
