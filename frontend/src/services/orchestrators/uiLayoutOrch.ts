import { getPlatformName, isCapacitorNative, isElectron } from '@/services/lego_blocks/integrations/fsBlock'
import {
  deriveUILayoutStateBlock,
  normalizeSafeAreaInsetsBlock,
  type UILayoutState,
  type UISafeAreaInsets,
} from '@/services/lego_blocks/units/uiLayoutBlock'

type UILayoutListener = (state: UILayoutState) => void
type UILayoutEventCallback = () => void

interface ProbeElementLike {
  style: { cssText: string }
  remove?: () => void
}

interface BodyLike {
  appendChild: (node: ProbeElementLike) => void
}

interface DocumentLike {
  documentElement?: { clientHeight: number }
  body?: BodyLike
  createElement: (tag: string) => ProbeElementLike
}

interface StyleLike {
  paddingTop?: string
  paddingRight?: string
  paddingBottom?: string
  paddingLeft?: string
}

interface EventSourceLike {
  addEventListener: (type: string, callback: UILayoutEventCallback) => void
  removeEventListener: (type: string, callback: UILayoutEventCallback) => void
}

interface VisualViewportLike extends EventSourceLike {
  width: number
  height: number
  /** 1, or how far two fingers magnified the window (pinchMagnifyBlock). */
  scale?: number
}

export interface UILayoutWindowLike extends EventSourceLike {
  innerWidth: number
  innerHeight: number
  visualViewport?: VisualViewportLike | null
  document?: DocumentLike
  getComputedStyle?: (element: ProbeElementLike) => StyleLike
}

export interface UILayoutRuntimeFlags {
  isElectron: boolean
  isCapacitorNative: boolean
  platformName: 'electron' | 'ios' | 'android' | 'web'
}

export interface UILayoutSnapshotOptions {
  windowRef?: UILayoutWindowLike | null
  runtimeFlags?: Partial<UILayoutRuntimeFlags>
  keyboardInset?: number
  safeAreaInsets?: Partial<UISafeAreaInsets> | null
}

export interface UILayoutSubscriptionOptions extends UILayoutSnapshotOptions {
  debounceMs?: number
}

const DEFAULT_DEBOUNCE_MS = 120
const KEYBOARD_INSET_MIN_PX = 120

function parseInsetPx(value: string | undefined): number {
  const parsed = Number.parseFloat((value ?? '').trim())
  if (!Number.isFinite(parsed)) return 0
  return parsed
}

function resolveWindowRef(windowRef?: UILayoutWindowLike | null): UILayoutWindowLike | null {
  if (windowRef) return windowRef
  if (typeof window === 'undefined') return null
  return window as unknown as UILayoutWindowLike
}

/**
 * `npm run look -- --phone` sets this on the dev server so a headless browser lays the app out as the
 * iPhone app does (list/detail pages, no web top bar). Layout only: the vault and every native call
 * stay on the web path, and a production build never reads it.
 */
function lookAsIosSurface(): boolean {
  return import.meta.env.DEV && typeof window !== 'undefined' && (window as { __ltmLookIosSurface?: boolean }).__ltmLookIosSurface === true
}

/** The status bar and home indicator, which a browser does not have: the iPhone's 59 and 34 points, an iPad's 24 and 20. */
function lookIosSafeArea({ width, height }: { width: number; height: number }): UISafeAreaInsets {
  if (Math.min(width, height) >= 700) return { top: 24, right: 0, bottom: 20, left: 0 }
  return width > height ? { top: 0, right: 59, bottom: 21, left: 59 } : { top: 59, right: 0, bottom: 34, left: 0 }
}

function resolveRuntimeFlags(flags?: Partial<UILayoutRuntimeFlags>): UILayoutRuntimeFlags {
  const look = !flags && lookAsIosSurface()
  const electron = flags?.isElectron ?? isElectron()
  const capacitor = flags?.isCapacitorNative ?? (look || isCapacitorNative())
  const platform = flags?.platformName ?? (look ? 'ios' : getPlatformName())
  return {
    isElectron: electron,
    isCapacitorNative: capacitor,
    platformName: platform,
  }
}

function readSafeAreaInsetsFromWindow(windowRef: UILayoutWindowLike | null): UISafeAreaInsets {
  if (!windowRef?.document?.body || !windowRef.document.createElement) {
    return normalizeSafeAreaInsetsBlock()
  }

  const probe = windowRef.document.createElement('div')
  probe.style.cssText = [
    'position: fixed',
    'visibility: hidden',
    'pointer-events: none',
    'inset: 0',
    'padding-top: var(--safe-area-inset-top, env(safe-area-inset-top))',
    'padding-right: var(--safe-area-inset-right, env(safe-area-inset-right))',
    'padding-bottom: var(--safe-area-inset-bottom, env(safe-area-inset-bottom))',
    'padding-left: var(--safe-area-inset-left, env(safe-area-inset-left))',
  ].join(';')

  try {
    windowRef.document.body.appendChild(probe)
    const style = windowRef.getComputedStyle?.(probe)
    return normalizeSafeAreaInsetsBlock({
      top: parseInsetPx(style?.paddingTop),
      right: parseInsetPx(style?.paddingRight),
      bottom: parseInsetPx(style?.paddingBottom),
      left: parseInsetPx(style?.paddingLeft),
    })
  } catch {
    return normalizeSafeAreaInsetsBlock()
  } finally {
    probe.remove?.()
  }
}

/** What is seen, at normal size: a magnified window shows less of the page, and is no smaller for it. */
function seenSize({ width, height, scale = 1 }: VisualViewportLike): { width: number; height: number } {
  return scale === 1 ? { width, height } : { width: Math.round(width * scale), height: Math.round(height * scale) }
}

function readViewport(windowRef: UILayoutWindowLike | null): { width: number; height: number } {
  if (!windowRef) {
    return { width: 1280, height: 800 }
  }

  const seen = windowRef.visualViewport ? seenSize(windowRef.visualViewport) : null
  const viewportWidth = seen?.width ?? windowRef.innerWidth
  const viewportHeight = seen?.height ?? windowRef.innerHeight

  return {
    width: Number.isFinite(viewportWidth) ? viewportWidth : 1280,
    height: Number.isFinite(viewportHeight) ? viewportHeight : 800,
  }
}

function readKeyboardInset(windowRef: UILayoutWindowLike | null): number {
  if (!windowRef?.visualViewport) return 0
  // On the iPhone `innerHeight` is as small as what is seen once iOS has pushed the page up to show
  // a field, and the keyboard was then taken for gone. The page itself keeps its height.
  const full = Math.max(windowRef.innerHeight, windowRef.document?.documentElement?.clientHeight ?? 0)
  const inset = full - seenSize(windowRef.visualViewport).height
  if (!Number.isFinite(inset) || inset < KEYBOARD_INSET_MIN_PX) return 0
  return inset
}

export function getUILayoutStateOrch(options: UILayoutSnapshotOptions = {}): UILayoutState {
  const windowRef = resolveWindowRef(options.windowRef)
  const viewport = readViewport(windowRef)
  const runtime = resolveRuntimeFlags(options.runtimeFlags)
  const keyboardInset = typeof options.keyboardInset === 'number'
    ? options.keyboardInset
    : readKeyboardInset(windowRef)
  const safeAreaInsets = options.safeAreaInsets
    ? normalizeSafeAreaInsetsBlock(options.safeAreaInsets)
    : (!options.runtimeFlags && lookAsIosSurface() ? lookIosSafeArea(viewport) : readSafeAreaInsetsFromWindow(windowRef))

  return deriveUILayoutStateBlock({
    viewportWidth: viewport.width,
    viewportHeight: viewport.height,
    isElectron: runtime.isElectron,
    isCapacitorNative: runtime.isCapacitorNative,
    platformName: runtime.platformName,
    keyboardInset,
    safeAreaInsets,
    isPhoneDevice: !runtime.isElectron && typeof navigator !== 'undefined' && /iPhone|iPod/i.test(navigator.userAgent),
  })
}

export function subscribeUILayoutOrch(
  listener: UILayoutListener,
  options: UILayoutSubscriptionOptions = {},
): () => void {
  const windowRef = resolveWindowRef(options.windowRef)
  if (!windowRef) {
    listener(getUILayoutStateOrch(options))
    return () => {}
  }

  const debounceMs = Math.max(0, Math.floor(options.debounceMs ?? DEFAULT_DEBOUNCE_MS))
  let timer: ReturnType<typeof setTimeout> | null = null

  const emit = () => {
    listener(getUILayoutStateOrch(options))
  }

  const scheduleEmit = () => {
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => {
      timer = null
      emit()
    }, debounceMs)
  }

  emit()
  windowRef.addEventListener('resize', scheduleEmit)
  windowRef.addEventListener('orientationchange', scheduleEmit)
  windowRef.addEventListener('ltm-safe-area', scheduleEmit) // the iOS shell, when the insets change
  windowRef.addEventListener('focusin', scheduleEmit)
  windowRef.addEventListener('focusout', scheduleEmit)
  windowRef.visualViewport?.addEventListener('resize', scheduleEmit)

  return () => {
    if (timer) {
      clearTimeout(timer)
      timer = null
    }
    windowRef.removeEventListener('resize', scheduleEmit)
    windowRef.removeEventListener('orientationchange', scheduleEmit)
    windowRef.removeEventListener('ltm-safe-area', scheduleEmit)
    windowRef.removeEventListener('focusin', scheduleEmit)
    windowRef.removeEventListener('focusout', scheduleEmit)
    windowRef.visualViewport?.removeEventListener('resize', scheduleEmit)
  }
}

export type { UILayoutState } from '@/services/lego_blocks/units/uiLayoutBlock'
