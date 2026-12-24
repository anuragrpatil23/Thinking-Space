import { useEffect, useState } from 'react'
import MoonSceneFitBlock from '@/components/lego_blocks/units/MoonSceneFitBlock'
import SkyBackdropBlock from '@/components/lego_blocks/units/SkyBackdropBlock'
import { DialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'
import { useCanvasThemeBlock } from '@/components/lego_blocks/hooks/shared/useCanvasThemeBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { selectAndSetVaultRoot } from '@/services/orchestrators/runtimeOrch'
import {
  BROWSER_VAULT_ROOT_BLOCK,
  getPersistedDirectoryHandle,
  initBrowserVaultFS,
  isBrowserFSAvailable,
  pickAndInitBrowserVaultFS,
} from '@/services/lego_blocks/integrations/browserVaultFsBlock'
import { isCapacitorNative, isElectron, setVaultFSInstance, setVaultRoot } from '@/services/lego_blocks/integrations/fsBlock'
import { APP_NAME_BLOCK } from '@/services/lego_blocks/units/appNameBlock'
import { askForExampleMentionBlock } from '@/services/lego_blocks/units/exampleTabsShownBlock'
import { getStoredVaultRoot } from '@/services/lego_blocks/units/storageKeyBlock'
import {
  readCachedUserProfileBlock,
  shownUserProfileBlock,
} from '@/services/lego_blocks/units/userProfileBlock'
import { useAccountFirstNameBlock } from '@/components/lego_blocks/hooks/shared/useShownUserProfileBlock'
import { ensureUserProfileOrch } from '@/services/orchestrators/userProfileOrch'
import { folderPickerPluginBlock } from '@/services/lego_blocks/units/folderPickerPluginBlock'

interface Props {
  onComplete: (vaultRoot: string) => void
}

export default function VaultSetup({ onComplete: finish }: Props) {
  // Nothing was opened on this device before: someone new, who is told once about the example tabs.
  const [isNew] = useState(() => !getStoredVaultRoot())
  const onComplete = (vaultRoot: string) => {
    if (isNew) askForExampleMentionBlock()
    finish(vaultRoot)
  }
  const theme = useCanvasThemeBlock({ followPhase: false })
  const [selecting, setSelecting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isAboutOpen, setAboutOpen] = useState(false)
  // On a Mac the account's first name. Other devices have none until it is said in Settings.
  const accountName = useAccountFirstNameBlock()

  const isElectronApp = isElectron()
  const isCapacitor = isCapacitorNative()
  const isNativeApp = isElectronApp || isCapacitor
  const hasBrowserFS = !isNativeApp && isBrowserFSAvailable()
  const isStaticWebBuild = import.meta.env.VITE_HASH_ROUTER === 'true'
  // Name of the folder this browser opened before, when it needs a click to
  // get permission back. Null until checked, or when there is none.
  const [reopenFolderName, setReopenFolderName] = useState<string | null>(null)

  // A returning browser: reconnect the folder silently if Chrome kept the
  // permission, otherwise offer it by name (asking needs a click).
  useEffect(() => {
    if (!hasBrowserFS || getStoredVaultRoot() !== BROWSER_VAULT_ROOT_BLOCK) return
    let cancelled = false
    void (async () => {
      try {
        if (await initBrowserVaultFS()) {
          if (!cancelled) onComplete(BROWSER_VAULT_ROOT_BLOCK)
          return
        }
        const handle = await getPersistedDirectoryHandle()
        if (!cancelled && handle) setReopenFolderName(handle.name)
      } catch {
        /* fall back to picking a folder */
      }
    })()
    return () => { cancelled = true }
    // Once per mount; onComplete is a fresh closure on every App render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasBrowserFS])

  const seedVaultProfile = async () => {
    const said = shownUserProfileBlock(readCachedUserProfileBlock(), accountName)
    await ensureUserProfileOrch({ name: said.name ?? '', symbol: said.symbol })
  }

  // Electron: use native folder picker via IPC
  const handleElectronSelect = async () => {
    setSelecting(true)
    setError(null)
    try {
      const selected = await selectAndSetVaultRoot()
      if (selected) {
        await seedVaultProfile()
        onComplete(selected)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to select folder')
    } finally {
      setSelecting(false)
    }
  }

  // Capacitor (iOS): open native folder picker showing local + iCloud
  const handleCapacitorSelect = async () => {
    setSelecting(true)
    setError(null)
    try {
      const result = await folderPickerPluginBlock.pickFolder()
      // Store the absolute path — CapacitorVaultFS will use it directly
      // Prefix with cap-picker: so we know it's a picker-selected absolute path
      const vaultMarker = `cap-picker:${result.url}`
      setVaultRoot(vaultMarker)
      await seedVaultProfile()
      onComplete(vaultMarker)
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      if (!msg.includes('cancel')) {
        setError(msg)
      }
    } finally {
      setSelecting(false)
    }
  }

  // Browser: use File System Access API
  const handleBrowserFolderPick = async () => {
    setSelecting(true)
    setError(null)
    try {
      const browserFS = await pickAndInitBrowserVaultFS()
      setVaultFSInstance(browserFS)
      setVaultRoot(BROWSER_VAULT_ROOT_BLOCK)
      await seedVaultProfile()
      onComplete(BROWSER_VAULT_ROOT_BLOCK)
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        // User cancelled
      } else {
        setError(err instanceof Error ? err.message : 'Failed to open folder')
      }
    } finally {
      setSelecting(false)
    }
  }

  // Browser, returning: ask for the earlier folder's permission from this click.
  const handleBrowserFolderReopen = async () => {
    setSelecting(true)
    setError(null)
    try {
      const browserFS = await initBrowserVaultFS({ prompt: true })
      if (!browserFS) {
        setError('Permission was not granted. Allow access, or select the folder again.')
        return
      }
      onComplete(BROWSER_VAULT_ROOT_BLOCK)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reopen folder')
    } finally {
      setSelecting(false)
    }
  }

  const chooseFolder = isElectronApp ? handleElectronSelect : isCapacitor ? handleCapacitorSelect : handleBrowserFolderPick
  const canChoose = isNativeApp || hasBrowserFS

  return (
    <div className="relative isolate h-dvh overflow-y-auto bg-background">
      <SkyBackdropBlock theme={theme} />
      <div className="relative z-10 flex min-h-dvh flex-col items-center px-6 pb-[calc(var(--ltm-safe-bottom,0px)+2rem)] pt-[calc(var(--ltm-safe-top,0px)+2rem)] text-center">
        <div className="flex w-full flex-1 flex-col items-center justify-center">
          <MoonSceneFitBlock />
          <h1 className="mt-6 text-4xl font-semibold tracking-tight">{APP_NAME_BLOCK}</h1>
          <p className="mt-3 max-w-[40ch] text-lead leading-6 text-muted-foreground">
            A quiet place to think and write. Your notes are ordinary files, in a folder of your own.
          </p>

          {canChoose ? (
            <>
              {reopenFolderName && (
                <Button size="lg" className="mt-9 min-w-40" onClick={() => { void handleBrowserFolderReopen() }} disabled={selecting}>
                  {selecting ? 'Opening…' : `Reopen “${reopenFolderName}”`}
                </Button>
              )}
              <Button
                size="lg" variant={reopenFolderName ? 'outline' : 'default'} className={reopenFolderName ? 'mt-3 min-w-40' : 'mt-9 min-w-40'}
                onClick={() => { void chooseFolder() }} disabled={selecting}
              >
                {selecting && !reopenFolderName ? 'Opening…' : 'Choose folder'}
              </Button>
              <p className="mt-3 max-w-[44ch] text-label text-muted-foreground">
                The one your notes are in, or a new one: you can make it in the window that opens.
              </p>
            </>
          ) : isStaticWebBuild && (
            <p className="mt-9 max-w-[44ch] text-reading leading-5 text-muted-foreground">
              Opening a folder from the web needs Chrome, Edge or Arc on a computer. On iPhone or iPad, use the
              Thinking Space app.
            </p>
          )}
          {error && <p role="alert" className="mt-4 max-w-[44ch] text-reading leading-5 text-destructive">{error}</p>}
        </div>
        <Button variant="link" className="mt-8 text-label text-muted-foreground" onClick={() => setAboutOpen(true)}>
          What it keeps, and where
        </Button>
      </div>

      {isAboutOpen && (
        <DialogBlock
          title="What it keeps, and where" width={480} onClose={() => setAboutOpen(false)}
          footer={<Button type="button" onClick={() => setAboutOpen(false)}>Done</Button>}
        >
          <div className="space-y-3 text-reading leading-relaxed text-muted-foreground">
            <p>
              <span className="font-medium text-foreground">In your folder:</span> your notes, which your other apps
              can open too, and a hidden folder called .thinking-space, where the app keeps its settings and earlier
              versions of your notes. To have them on your other devices, pick a folder that iCloud, Dropbox or a
              similar service keeps in sync.
            </p>
            {isElectronApp && (
              <p>
                <span className="font-medium text-foreground">On this computer:</span> the app’s own files, in a
                hidden folder called .thinking-space in your home folder, and a command called thinkspc, in
                .local/bin. AI agents you run yourself use it to work with your notes. You never have to. If you use
                Claude Code or Codex, the app also reads their sessions here, to show you what you worked on.
              </p>
            )}
            {hasBrowserFS && (
              <p>
                <span className="font-medium text-foreground">In this browser:</span> which folder you chose, and a
                list of your notes that makes finding them fast. Clearing the browser’s data removes only that.
              </p>
            )}
            <p>
              <span className="font-medium text-foreground">On the internet:</span> nothing, unless you connect a
              service or an AI yourself.{isElectronApp && ' The app only looks whether there is a newer version of it.'}
            </p>
            <p>You can choose another folder later in Settings. The notes in this one stay where they are.</p>
          </div>
        </DialogBlock>
      )}
    </div>
  )
}
