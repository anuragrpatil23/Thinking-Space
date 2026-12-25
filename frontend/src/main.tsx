import './services/lego_blocks/units/promiseWithResolversPolyfillBlock'
// Before anything that reads a setting: what an agent changed while the app was closed.
import './services/orchestrators/pageSettingsStartOrch'
import { installConsoleNoiseFilterBlock } from './services/lego_blocks/units/consoleNoiseFilterBlock'
import { enforceIPhoneViewportNoZoomBlock } from './services/lego_blocks/units/iphoneViewportBlock'
import { requestPersistentStorageBlock } from './services/lego_blocks/units/persistentStorageBlock'
import { installKeyboardNavBlock } from './services/lego_blocks/units/keyboardNavBlock'
import { startTickHapticsBlock } from './services/lego_blocks/units/hapticBlock'
import { startAppZoomBlock } from './services/lego_blocks/units/appZoomBlock'
import { startPinchMagnifyBlock } from './services/lego_blocks/units/pinchMagnifyBlock'
import { startHoverNamesBlock } from './components/lego_blocks/units/hoverNamesBlock'
import { startNativeCaretBlock } from './components/lego_blocks/units/nativeCaretStartBlock'
import { installReadingTraceConsoleBlock } from './services/lego_blocks/units/readingTraceBlock'
import { drainReadingJournalOrch } from './services/orchestrators/readingJournalDrainOrch'
import { drainReadingMarkJournalOrch } from '@/services/orchestrators/readingMarksOrch'
import { moveSavedKeysOrch } from '@/services/orchestrators/savedKeysMoveOrch'

startAppZoomBlock()
installConsoleNoiseFilterBlock()
installKeyboardNavBlock()
startHoverNamesBlock()
startNativeCaretBlock()
startTickHapticsBlock()
enforceIPhoneViewportNoZoomBlock()
startPinchMagnifyBlock()
requestPersistentStorageBlock()
installReadingTraceConsoleBlock()
// Recover any sitting the app died holding. Fire-and-forget: it must not delay
// first paint, and an entry that fails to drain stays journalled for next time.
void drainReadingJournalOrch()
void drainReadingMarkJournalOrch()
// Keys an older version left in localStorage go to the secure store. Not awaited: anything that needs a key waits for it itself.
void moveSavedKeysOrch()
import React from 'react'
import ReactDOM from 'react-dom/client'
import { HashRouter, BrowserRouter } from 'react-router-dom'
import App from './App'
import { firstPageReadyBlock } from '@/pages/appPagesBlock'
import { MarkdownViewerProvider } from './components/orchestrators/MarkdownViewerOrch'
import { UILayoutProviderBlock } from '@/components/lego_blocks/units/UILayoutBlock'
import { UIThemeProviderBlock } from './components/lego_blocks/units/UIThemeBlock'
import { isElectron, isCapacitorNative } from './services/lego_blocks/integrations/fsBlock'
import { purgeStaticWebSecretsBlock } from './services/lego_blocks/units/storageKeyBlock'
import './index.css'
import './themes/tasks.css'

// Electron, Capacitor and the static Pages build use HashRouter (no server to
// handle routes). Web uses BrowserRouter with /thinking-space.
purgeStaticWebSecretsBlock()

const isLocalApp = isElectron() || isCapacitorNative()
const useHashRouter = isLocalApp || import.meta.env.VITE_HASH_ROUTER === 'true'
const Router = useHashRouter ? HashRouter : BrowserRouter
// A Simulator build made to be looked at (VITE_LTM_LOOK_START=1, which no ship sets) listens to
// `npm run look:ios`: which page to open, with which settings, and where things stand on it
// (lookAskBlock.ts, docs/workflows/look-in-the-iphone-simulator.md).
if (import.meta.env.VITE_LTM_LOOK_START === '1' && useHashRouter) {
  void import('@/components/lego_blocks/units/lookAskBlock').then(m => m.listenForLookBlock())
}
const webBasename = '/thinking-space'
// Navigation commits right away instead of as a React transition. As a
// transition the old tab stayed on screen until the next one had finished
// rendering in the background, and that render restarted on every unrelated
// state update: a click on a heavy tab did nothing for about a second.
const routerProps = useHashRouter
  ? { useTransitions: false }
  : { basename: webBasename, useTransitions: false }
const disableStrictModeForCapacitorDebug = import.meta.env.DEV && isCapacitorNative()

const appTree = (
  <Router {...routerProps}>
    <UIThemeProviderBlock>
      <UILayoutProviderBlock>
        <MarkdownViewerProvider>
          <App />
        </MarkdownViewerProvider>
      </UILayoutProviderBlock>
    </UIThemeProviderBlock>
  </Router>
)

const root = ReactDOM.createRoot(document.getElementById('root')!)
void firstPageReadyBlock().then(() => root.render(
  disableStrictModeForCapacitorDebug
    ? appTree
    : <React.StrictMode>{appTree}</React.StrictMode>,
))
