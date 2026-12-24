// Where a window of the app stands, how large it is, and its frame: size and place, the Mac's
// glass and buttons, the icon. What it may load and do is in setup.ts and windowGuardBlock.ts.

import { nativeImage, screen, type BrowserWindow, type NativeImage, type Rectangle } from 'electron';
import { resolveAppIconPathBlock } from './appIconPathBlock';

/** 128 points, the largest the Dock shows an icon, on a Retina screen. */
const DOCK_ICON_PX = 256;
const MAC_TRAFFIC_LIGHT_POSITION = { x: 14, y: 14 };
export const DEFAULT_WINDOW_WIDTH = 1400;
export const DEFAULT_WINDOW_HEIGHT = 900;
const MIN_WINDOW_WIDTH = 960;
const MIN_WINDOW_HEIGHT = 640;

interface PersistedWindowStateBlock {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
}

interface SafeWindowBoundsBlock {
  x?: number;
  y?: number;
  width: number;
  height: number;
}

function isFiniteNumberBlock(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function clampNumberBlock(value: number, min: number, max: number): number {
  if (max <= min) return min;
  return Math.min(Math.max(value, min), max);
}

function rectsIntersectBlock(left: Rectangle, right: Rectangle): boolean {
  return left.x < right.x + right.width
    && left.x + left.width > right.x
    && left.y < right.y + right.height
    && left.y + left.height > right.y;
}

function pickDisplayForBoundsBlock(bounds: Rectangle) {
  const displays = screen.getAllDisplays();
  const exactMatch = displays.find((display) => rectsIntersectBlock(bounds, display.workArea));
  return exactMatch ?? screen.getPrimaryDisplay();
}

/** Where a window opens: where it was, as far as that is on a screen there is. */
export function resolveSafeWindowBoundsBlock(
  state: PersistedWindowStateBlock,
  defaults: { width: number; height: number },
): SafeWindowBoundsBlock {
  const primaryWorkArea = screen.getPrimaryDisplay().workArea;
  const desiredWidth = isFiniteNumberBlock(state.width) ? state.width : defaults.width;
  const desiredHeight = isFiniteNumberBlock(state.height) ? state.height : defaults.height;
  const width = clampNumberBlock(desiredWidth, MIN_WINDOW_WIDTH, primaryWorkArea.width);
  const height = clampNumberBlock(desiredHeight, MIN_WINDOW_HEIGHT, primaryWorkArea.height);

  if (isFiniteNumberBlock(state.x) && isFiniteNumberBlock(state.y)) {
    const desiredBounds = { x: state.x, y: state.y, width, height };
    const workArea = pickDisplayForBoundsBlock(desiredBounds).workArea;
    return {
      width: Math.min(width, workArea.width),
      height: Math.min(height, workArea.height),
      x: clampNumberBlock(state.x, workArea.x, workArea.x + Math.max(0, workArea.width - width)),
      y: clampNumberBlock(state.y, workArea.y, workArea.y + Math.max(0, workArea.height - height)),
    };
  }

  return { width, height };
}

export function windowChromeOptionsBlock() {
  if (process.platform === 'darwin') {
    return {
      frame: false,
      titleBarStyle: 'hidden' as const,
      roundedCorners: true,
      // Native NSVisualEffectView blur behind the window; the renderer keeps
      // the shell chrome translucent so desktop content bleeds through like
      // the Finder sidebar. `transparent: true` must NOT be set here — it
      // suppresses the vibrancy view and leaves a static see-through window.
      // Requires the transparent html/body/#root chain in App.tsx.
      vibrancy: 'sidebar' as const,
      visualEffectState: 'followWindow' as const,
      trafficLightPosition: MAC_TRAFFIC_LIGHT_POSITION,
    };
  }
  return {
    roundedCorners: true,
  };
}

export function hidesNativeMenuBarBlock(): boolean {
  return process.platform === 'win32';
}

export function applyNativeMenuBarBlock(targetWindow: BrowserWindow): void {
  if (!hidesNativeMenuBarBlock()) return;
  targetWindow.setAutoHideMenuBar(true);
  targetWindow.setMenuBarVisibility(false);
}

/**
 * Preserve rounded-corner window chrome by avoiding restored maximized/fullscreen states.
 */
export function keepRoundedWindowBlock(targetWindow: BrowserWindow): void {
  if (targetWindow.isMaximized()) {
    targetWindow.unmaximize();
  }

  if (targetWindow.isFullScreen()) {
    targetWindow.setFullScreen(false);
  }

  if (process.platform === 'darwin' && targetWindow.isSimpleFullScreen()) {
    targetWindow.setSimpleFullScreen(false);
  }
}

/** The icon for the Dock, as large as the Dock and the app switcher can show it. macOS keeps what it is
 *  given for as long as the app runs: the whole 1024-pixel picture is some 30 MB there. */
export function dockIconBlock(icon: NativeImage): NativeImage {
  return icon.resize({ width: DOCK_ICON_PX, height: DOCK_ICON_PX, quality: 'best' });
}

export function createAppIconBlock() {
  const iconPath = resolveAppIconPathBlock();
  const icon = nativeImage.createFromPath(iconPath);
  if (icon.isEmpty()) {
    console.warn(`[electron] Unable to load app icon from ${iconPath}`);
  }
  return icon;
}

export function applyMacWindowButtonsBlock(targetWindow: BrowserWindow): void {
  if (process.platform !== 'darwin') return;
  targetWindow.setWindowButtonVisibility(true);
  targetWindow.setWindowButtonPosition(MAC_TRAFFIC_LIGHT_POSITION);
}

export function usesConfiguredBackgroundBlock(): boolean {
  return process.platform !== 'darwin';
}
