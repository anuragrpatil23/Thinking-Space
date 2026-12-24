import { useEffect, useRef, useState } from 'react'
import { InlineEditorBlock, preloadInlineEditorBlock, type InlineEditorBlockHandle } from '@/components/lego_blocks/units/ui/InlineEditorBlock'
import { FolderOpen, User } from 'lucide-react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { selectAndSetVaultRoot } from '@/services/orchestrators/runtimeOrch'
import {
  isElectron,
  isCapacitorNative,
  BROWSER_VAULT_ROOT_BLOCK,
  getPersistedDirectoryHandle,
  initBrowserVaultFS,
  isBrowserFSAvailable,
  pickAndInitBrowserVaultFS,
  setVaultFSInstance,
  setVaultRoot,
} from '@/services/lego_blocks/integrations/fsBlock'
import { askForExampleMentionBlock } from '@/services/lego_blocks/units/exampleTabsShownBlock'
import { getStoredVaultRoot } from '@/services/lego_blocks/units/storageKeyBlock'
import {
  deriveUserProfileSymbolBlock,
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
  const profileNameEditorRef = useRef<InlineEditorBlockHandle | null>(null)
  const profileSymbolEditorRef = useRef<InlineEditorBlockHandle | null>(null)
  useEffect(() => { preloadInlineEditorBlock() }, [])
  const said = shownUserProfileBlock(readCachedUserProfileBlock(), null)
  const [selecting, setSelecting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [profileNameInput, setProfileNameInput] = useState(said.name ?? '')
  const [profileSymbolInput, setProfileSymbolInput] = useState(said.symbol)
  // On a Mac the account's first name is filled in, unless something is already there. Other devices ask.
  const accountName = useAccountFirstNameBlock()
  useEffect(() => { if (accountName) setProfileNameInput(current => current || accountName) }, [accountName])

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

  const initial = profileNameInput.trim() ? deriveUserProfileSymbolBlock(profileNameInput) : ''
  const profilePreviewSymbol = profileSymbolInput.trim() || initial

  const seedVaultProfile = async () => {
    await ensureUserProfileOrch({
      name: profileNameInput.trim(),
      symbol: profileSymbolInput.trim(),
    })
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

  const handleNativeSelect = isElectronApp ? handleElectronSelect : handleCapacitorSelect

  return (
    <div className="h-dvh overflow-y-auto bg-background">
      <div className="mx-auto flex min-h-dvh w-full max-w-2xl items-start justify-center px-4 py-8 sm:px-6 lg:px-8">
        <div className="mx-auto w-full max-w-lg text-center">
        <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10">
          <FolderOpen className="h-8 w-8 text-primary" />
        </div>
        <h1 className="text-3xl font-semibold tracking-tight">Choose your folder</h1>
        <p className="mt-3 text-lead leading-6 text-muted-foreground">
          {isNativeApp
            ? 'Everything you write is kept in it as ordinary files. Pick the folder your notes are in, or make a new, empty one.'
            : 'Everything you write is kept in it as ordinary files. Pick the folder your notes are in, or a new, empty one.'}
        </p>
        <p className="mt-2 text-reading leading-5 text-muted-foreground">
          To have your notes on your other devices too, pick one that iCloud, Dropbox or a similar service keeps in sync.
        </p>

        <div className="mt-6 space-y-3 text-left">
          <div className="space-y-1.5">
            <label id="ltm-vault-setup-profile-name-label" onClick={() => profileNameEditorRef.current?.focus()} className="text-label leading-4 font-medium text-muted-foreground">
              Your name
            </label>
            <div
              onMouseDown={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); profileNameEditorRef.current?.focus() } }}
              className="flex h-10 w-full items-center rounded-md border border-input bg-background px-3 text-reading leading-5 text-foreground focus-within:border-ring"
            >
              <InlineEditorBlock
                ref={profileNameEditorRef}
                className="min-w-0 flex-1 overflow-hidden"
                value={profileNameInput}
                onChange={setProfileNameInput}
                placeholder="Your first name (optional)"
                markdown={false}
                ariaLabelledBy="ltm-vault-setup-profile-name-label"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label id="ltm-vault-setup-profile-symbol-label" onClick={() => profileSymbolEditorRef.current?.focus()} className="text-label leading-4 font-medium text-muted-foreground">
              Profile symbol
            </label>
            <div className="flex items-center gap-2">
              <div
                onMouseDown={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); profileSymbolEditorRef.current?.focus() } }}
                className="flex h-10 w-full items-center rounded-md border border-input bg-background px-3 text-reading leading-5 text-foreground focus-within:border-ring"
              >
                <InlineEditorBlock
                  ref={profileSymbolEditorRef}
                  className="min-w-0 flex-1 overflow-hidden"
                  value={profileSymbolInput}
                  onChange={setProfileSymbolInput}
                  placeholder={initial}
                  markdown={false}
                  ariaLabelledBy="ltm-vault-setup-profile-symbol-label"
                />
              </div>
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border/70 bg-muted/25 text-reading leading-5 font-semibold text-foreground">
                {profilePreviewSymbol || <User className="h-4 w-4" aria-hidden />}
              </span>
            </div>
            <p className="text-label leading-4 text-muted-foreground">
              A letter or an emoji that stands for you, beside your comments. You can change both later in Settings. A folder you have used before keeps the ones it has.
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-3">
          {isNativeApp && (
            <Button size="lg" onClick={handleNativeSelect} disabled={selecting}>
              {selecting ? 'Selecting…' : (
                <>
                  <FolderOpen />
                  Choose folder
                </>
              )}
            </Button>
          )}

          {hasBrowserFS && reopenFolderName && (
            <Button size="lg" onClick={() => { void handleBrowserFolderReopen() }} disabled={selecting}>
              {selecting ? 'Opening…' : (
                <>
                  <FolderOpen />
                  Reopen “{reopenFolderName}”
                </>
              )}
            </Button>
          )}

          {hasBrowserFS && (
            <Button
              variant={reopenFolderName ? 'outline' : 'default'} size="lg"
              onClick={handleBrowserFolderPick}
              disabled={selecting}
            >
              {selecting ? 'Opening…' : (
                <>
                  <FolderOpen />
                  Choose folder
                </>
              )}
            </Button>
          )}

          {isStaticWebBuild && !hasBrowserFS && (
            <p className="text-reading leading-5 text-muted-foreground">
              Opening a folder from the web needs Chrome, Edge or Arc on a computer. On iPhone or iPad, use the
              Thinking Space app.
            </p>
          )}

        </div>

        {error && (
          <p className="mt-4 text-reading leading-5 text-destructive">{error}</p>
        )}

        <div className="mt-8 rounded-md border border-border/60 bg-muted/20 px-3 py-3 text-left sm:px-4">
          <details>
            <summary className="text-reading leading-5 font-medium text-foreground">
              Learn more
            </summary>
            <div className="mt-2 space-y-3 text-reading leading-relaxed text-muted-foreground">
              <p>
                Thinking Space makes it easy to think and act on things that you care about. Everything you write
                stays an ordinary file in your folder, so your other apps can open it, and so can an AI you choose.
              </p>
              <p>
                <span className="font-medium text-foreground">In your folder:</span> your notes, and a hidden folder
                called .thinking-space, where the app keeps its settings and earlier versions of your notes.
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
          </details>
        </div>
      </div>
      </div>
    </div>
  )
}
