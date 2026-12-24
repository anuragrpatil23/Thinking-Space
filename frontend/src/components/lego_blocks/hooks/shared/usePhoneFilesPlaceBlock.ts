import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useNativeBackHandlerBlock } from '@/components/lego_blocks/hooks/shared/useNativeBackHandlerBlock'
import { useRouteActivityBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
import { isCapacitorNative } from '@/services/lego_blocks/integrations/fsBlock'
import { askForNewNoteBlock } from '@/services/lego_blocks/units/newNoteRequestBlock'
import { popNativeNavigationBlock, pushNativeNavigationBlock, pushNativeWithForwardBlock, setNativeNavigationStackBlock } from '@/services/lego_blocks/units/topChromeNativeBridgeBlock'

const ROUTE = '/thinking-space'
const NEW_NOTE_ROUTE = '/new-thought'
const KEY = 'ltm.phoneFiles.v1'
const SLIDE_MS = 450

interface Place {
  /** The folders gone into, the last one on screen. Not its whole path: from an open tree one goes in two deep at once, and Back returns there. */
  trail: string[]
  /** The folders folded open in place. */
  unfolded: string[]
  /** The whole tree, files too, in place of one folder at a time. */
  wholeTree: boolean
}

function readPlace(): Place {
  try {
    const kept = JSON.parse(window.localStorage.getItem(KEY) ?? '{}') as Partial<Record<keyof Place, unknown>>
    const paths = (value: unknown) => (Array.isArray(value) ? value.filter((one): one is string => typeof one === 'string' && one !== '') : [])
    return { trail: paths(kept.trail), unfolded: paths(kept.unfolded), wholeTree: kept.wholeTree === true }
  } catch {
    return { trail: [], unfolded: [], wholeTree: false }
  }
}

/**
 * Where one is in the iPhone's files, kept on this phone: the folder one was in last is where one comes back
 * to. Going into a folder is a step of the phone's own navigation, so it slides in, and the dock's Back and a
 * swipe from the edge go out of it again. `fileShown`: a file covers the list, one step further.
 */
export function usePhoneFilesPlaceBlock(onPhone: boolean, fileShown: boolean) {
  const [place, setPlace] = useState(readPlace)
  const { trail, unfolded, wholeTree } = place
  const folder = trail[trail.length - 1] ?? ''
  useEffect(() => {
    try { window.localStorage.setItem(KEY, JSON.stringify(place)) } catch { /* full: it starts at the top next time */ }
  }, [place])

  const isNative = onPhone && isCapacitorNative()
  const inFront = useRouteActivityBlock()
  const depth = wholeTree ? 0 : trail.length
  const now = useRef({ depth, fileShown })
  now.current = { depth, fileShown }
  /** The phone's steps up to the list as it is now. Only their number counts for Back. */
  const steps = useCallback(() => Array<string>(now.current.depth + 1).fill(ROUTE), [])

  /* A note written from here (the pencil) slides in over the folder and is a step of its own: Back comes
     here, and the phone counts both ways itself. */
  const writing = useRef<'no' | 'yes' | 'over'>('no')
  const [isWriting, setWriting] = useState(false)
  useNativeBackHandlerBlock({ active: isWriting, route: ROUTE, steps: () => steps().length, under: NEW_NOTE_ROUTE, onBack: () => { writing.current = 'over'; setWriting(false) } })
  const navigate = useNavigate()
  const writeHere = useCallback(async () => {
    askForNewNoteBlock(folder || null)
    if (!isNative) return navigate(NEW_NOTE_ROUTE)
    try {
      await setNativeNavigationStackBlock(steps())
      writing.current = 'yes'
      setWriting(true)
      await pushNativeNavigationBlock(NEW_NOTE_ROUTE)
    } catch {
      navigate(NEW_NOTE_ROUTE)
    }
  }, [folder, isNative, navigate, steps])
  const leave = useCallback(() => {
    if (writing.current === 'no' && now.current.depth > 0) void setNativeNavigationStackBlock([ROUTE]).catch(() => undefined)
  }, [])

  // The app starts, or this page comes to the front, inside a folder: Back must know the way out. Not at any
  // other time, for a step that is still sliding counts itself when it ends.
  useEffect(() => {
    if (!isNative || !inFront) return undefined
    const cameBack = writing.current === 'over'
    writing.current = 'no'
    setWriting(false)
    if (cameBack) return leave
    if (now.current.depth > 0) void setNativeNavigationStackBlock([...steps(), ...(now.current.fileShown ? [ROUTE] : [])]).catch(() => undefined)
    return leave
  }, [inFront, isNative, leave, steps])

  const goOut = useCallback(() => setPlace(was => ({ ...was, trail: was.trail.slice(0, -1) })), [])
  useNativeBackHandlerBlock({ active: onPhone && inFront && !fileShown && depth > 0, route: ROUTE, steps: () => now.current.depth, onBack: goOut })

  const enteredAt = useRef(-SLIDE_MS)
  const enter = useCallback(async (path: string) => {
    // A second touch while the first still slides would be counted as a step, and Back would have one too many
    if (performance.now() - enteredAt.current < SLIDE_MS) return
    enteredAt.current = performance.now()
    const goIn = () => setPlace(was => ({ ...was, trail: [...was.trail, path] }))
    if (!isNative) return goIn()
    try {
      await setNativeNavigationStackBlock(steps())
      await pushNativeWithForwardBlock(ROUTE, goIn)
    } catch (error) {
      console.warn('[files] the phone could not slide the folder in', error)
      goIn()
    }
  }, [isNative, steps])

  const back = useCallback(async () => {
    if (!isNative) return goOut()
    try {
      await setNativeNavigationStackBlock(steps())
      await popNativeNavigationBlock()
    } catch {
      goOut()
    }
  }, [goOut, isNative, steps])

  const setUnfolded = useCallback((change: (was: string[]) => string[]) => setPlace(was => ({ ...was, unfolded: change(was.unfolded) })), [])
  const setWholeTree = useCallback((whole: boolean) => {
    setPlace(was => ({ ...was, wholeTree: whole }))
    now.current = { ...now.current, depth: whole ? 0 : trail.length }
    if (isNative) void setNativeNavigationStackBlock(steps()).catch(() => undefined)
  }, [isNative, steps, trail.length])

  return useMemo(() => ({
    folder, cameFrom: trail.length > 0 ? trail[trail.length - 2] ?? '' : null, unfolded, wholeTree,
    enter, back, writeHere, steps, setUnfolded, setWholeTree,
  }), [back, enter, writeHere, folder, setUnfolded, setWholeTree, steps, trail, unfolded, wholeTree])
}

export type PhoneFilesPlaceBlock = ReturnType<typeof usePhoneFilesPlaceBlock>
