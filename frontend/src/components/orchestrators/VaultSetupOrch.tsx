import { useEffect, useRef, useState } from 'react'
import { InlineEditorBlock, preloadInlineEditorBlock, type InlineEditorBlockHandle } from '@/components/lego_blocks/units/ui/InlineEditorBlock'
import { FolderOpen, Check, Server } from 'lucide-react'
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
import { getStoredVaultRoot } from '@/services/lego_blocks/units/storageKeyBlock'
import { probeBackendConnectionBlock } from '@/services/lego_blocks/units/backendConnectionBlock'
import {
  deriveUserProfileSymbolBlock,
  readCachedUserProfileBlock,
} from '@/services/lego_blocks/units/userProfileBlock'
import { ensureUserProfileOrch } from '@/services/orchestrators/userProfileOrch'
import { folderPickerPluginBlock } from '@/services/lego_blocks/units/folderPickerPluginBlock'

interface Props {
  onComplete: (vaultRoot: string) => void
}

export default function VaultSetup({ onComplete }: Props) {
  const profileNameEditorRef = useRef<InlineEditorBlockHandle | null>(null)
  const profileSymbolEditorRef = useRef<InlineEditorBlockHandle | null>(null)
  useEffect(() => { preloadInlineEditorBlock() }, [])
  const cachedProfile = readCachedUserProfileBlock()
  const [selecting, setSelecting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [profileNameInput, setProfileNameInput] = useState(cachedProfile.name)
  const [profileSymbolInput, setProfileSymbolInput] = useState(cachedProfile.symbol)

  const isElectronApp = isElectron()
  const isCapacitor = isCapacitorNative()
  const isNativeApp = isElectronApp || isCapacitor
  const hasBrowserFS = !isNativeApp && isBrowserFSAvailable()
  // The static Pages build has no backend to connect to.
  const isStaticWebBuild = import.meta.env.VITE_HASH_ROUTER === 'true'
  const hasBackendOption = !isNativeApp && !isStaticWebBuild
  const isBackendReconnect = getStoredVaultRoot() === 'web-backend'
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

  const profilePreviewSymbol = profileSymbolInput.trim() || deriveUserProfileSymbolBlock(profileNameInput)

  const validateProfile = (): boolean => {
    if (profileNameInput.trim()) return true
    setError('Please enter your name before selecting a Thinking Space folder.')
    return false
  }

  const seedVaultProfile = async () => {
    await ensureUserProfileOrch({
      name: profileNameInput.trim(),
      symbol: profileSymbolInput.trim(),
    })
  }

  // Electron: use native folder picker via IPC
  const handleElectronSelect = async () => {
    if (!validateProfile()) return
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
    if (!validateProfile()) return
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
    if (!validateProfile()) return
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

  // Web: connect/refresh FastAPI backend and verify vault access.
  const handleBackendConnect = async () => {
    if (!validateProfile()) return
    setSelecting(true)
    setError(null)
    try {
      const probe = await probeBackendConnectionBlock(true)
      if (!probe.connected) {
        throw new Error(probe.error || 'Backend is reachable but Thinking Space folder is unavailable')
      }
      setVaultRoot('web-backend')
      await seedVaultProfile()
      onComplete('web-backend')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to connect to backend')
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
        <h1 className="text-3xl font-semibold tracking-tight">Select Thinking Space</h1>
        <p className="mt-3 text-base text-muted-foreground">
          {isNativeApp
            ? 'Choose your existing notes folder, or create a new folder where you want to store your notes.'
            : 'Choose how to connect to your Thinking Space folder.'}
        </p>
        <p className="mt-2 text-sm text-muted-foreground">
          Recommended: select a cloud-synced folder so your notes stay available across your devices.
        </p>

        <div className="mt-6 space-y-3 text-left">
          <div className="space-y-1.5">
            <label id="ltm-vault-setup-profile-name-label" onClick={() => profileNameEditorRef.current?.focus()} className="text-xs font-medium uppercase tracking-[0.08em] text-muted-foreground">
              Your Name
            </label>
            <div
              onMouseDown={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); profileNameEditorRef.current?.focus() } }}
              className="flex h-10 w-full items-center rounded-md border border-input bg-background px-3 text-sm text-foreground focus-within:border-ring"
            >
              <InlineEditorBlock
                ref={profileNameEditorRef}
                className="min-w-0 flex-1 overflow-hidden"
                value={profileNameInput}
                onChange={setProfileNameInput}
                placeholder="Enter your name"
                markdown={false}
                ariaLabelledBy="ltm-vault-setup-profile-name-label"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label id="ltm-vault-setup-profile-symbol-label" onClick={() => profileSymbolEditorRef.current?.focus()} className="text-xs font-medium uppercase tracking-[0.08em] text-muted-foreground">
              Profile Symbol
            </label>
            <div className="flex items-center gap-2">
              <div
                onMouseDown={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); profileSymbolEditorRef.current?.focus() } }}
                className="flex h-10 w-full items-center rounded-md border border-input bg-background px-3 text-sm text-foreground focus-within:border-ring"
              >
                <InlineEditorBlock
                  ref={profileSymbolEditorRef}
                  className="min-w-0 flex-1 overflow-hidden"
                  value={profileSymbolInput}
                  onChange={setProfileSymbolInput}
                  placeholder={deriveUserProfileSymbolBlock(profileNameInput)}
                  markdown={false}
                  ariaLabelledBy="ltm-vault-setup-profile-symbol-label"
                />
              </div>
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border/70 bg-muted/25 text-sm font-semibold text-foreground">
                {profilePreviewSymbol}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              This will be used for comments and profile displays. Saved in your Thinking Space folder under `.thinking-space/profile.json`; a folder that already has one keeps it.
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-3">
          {isNativeApp && (
            <Button size="lg" onClick={handleNativeSelect} disabled={selecting}>
              {selecting ? 'Selecting...' : (
                <>
                  <FolderOpen className="mr-2 h-4 w-4" />
                  Select Thinking Space
                </>
              )}
            </Button>
          )}

          {hasBrowserFS && reopenFolderName && (
            <Button size="lg" onClick={() => { void handleBrowserFolderReopen() }} disabled={selecting}>
              {selecting ? 'Opening...' : (
                <>
                  <FolderOpen className="mr-2 h-4 w-4" />
                  Reopen “{reopenFolderName}”
                </>
              )}
            </Button>
          )}

          {hasBrowserFS && (
            <Button
              size="lg"
              variant={reopenFolderName ? 'outline' : 'default'}
              onClick={handleBrowserFolderPick}
              disabled={selecting}
            >
              {selecting ? 'Opening...' : (
                <>
                  <FolderOpen className="mr-2 h-4 w-4" />
                  Select Thinking Space Folder
                </>
              )}
            </Button>
          )}

          {isStaticWebBuild && !hasBrowserFS && (
            <p className="text-sm text-muted-foreground">
              Opening a folder from the web needs Chrome, Edge or Arc on a computer. On iPhone or iPad, use the
              Thinking Space app.
            </p>
          )}

          {hasBackendOption && (
            <div className="space-y-2 text-left">
              <Button
                size="lg"
                variant={hasBrowserFS ? 'outline' : 'default'}
                onClick={() => { void handleBackendConnect() }}
                disabled={selecting}
                className="w-full"
              >
                <Server className="mr-2 h-4 w-4" />
                {selecting
                  ? (isBackendReconnect ? 'Refreshing Backend...' : 'Connecting Backend...')
                  : (isBackendReconnect ? 'Refresh Backend Connection' : 'Connect to Backend')}
              </Button>
              <p className="text-xs text-muted-foreground">
                Backend mode does not use a browser folder picker. The Thinking Space folder path is configured on the backend via
                `LTM_VAULT_ROOT` or `THINK_SPACE_VAULT_ROOT`.
              </p>
            </div>
          )}
        </div>

        {error && (
          <p className="mt-4 text-sm text-destructive">{error}</p>
        )}

        <div className="mt-8 rounded-md border border-border/60 bg-muted/20 px-3 py-3 text-left sm:px-4">
          <details>
            <summary className="cursor-pointer text-sm font-medium text-foreground">
              Learn more
            </summary>
            <div className="mt-2 space-y-3 text-sm leading-relaxed text-muted-foreground">
              <p>
                Think of your notes folder as a database, with Thinking Space as the helpful layer on top that makes
                creation, management, and usage easier with AI of your choice. It aims to remove boring, tedious,
                and repetitive parts of knowledge-base creation so your notes become your long-term memory.
                All your thoughts compound.
              </p>
              <p>
                Thinking Space does not impose any way of thinking or organization. It stays yours. It provides
                helpful tools out of the box.
              </p>
              <p>
                Thinking Space was designed to be extendable with AI and is open source. You are encouraged to
                download the source, use AI to add features, and tinker with it to make it your own.
              </p>

              <div className="flex items-start gap-2">
                <Check className="mt-1 h-3 w-3 shrink-0 text-success-vivid" />
                <span>Works alongside Obsidian — no conflicts</span>
              </div>
              <div className="flex items-start gap-2">
                <Check className="mt-1 h-3 w-3 shrink-0 text-success-vivid" />
                <span>All data stays on your machine — nothing is uploaded</span>
              </div>
              <div className="flex items-start gap-2">
                <Check className="mt-1 h-3 w-3 shrink-0 text-success-vivid" />
                <span>You can change the Thinking Space folder later in settings</span>
              </div>
              <div className="flex items-start gap-2">
                <Check className="mt-1 h-3 w-3 shrink-0 text-success-vivid" />
                <span>Changing folders does not delete notes from your previous folder</span>
              </div>
              <div className="flex items-start gap-2">
                <Check className="mt-1 h-3 w-3 shrink-0 text-success-vivid" />
                <span>When you switch folders, Thinking Space reloads and rebuilds local cache from the selected folder</span>
              </div>
              <div className="flex items-start gap-2">
                <Check className="mt-1 h-3 w-3 shrink-0 text-success-vivid" />
                <span>Clear Cache removes local app cache and local API/OAuth credentials, but does not delete your notes</span>
              </div>
              <div className="flex items-start gap-2">
                <Check className="mt-1 h-3 w-3 shrink-0 text-success-vivid" />
                <span>Electron Webull secure credentials are kept unless you clear them from Webull settings</span>
              </div>
              {hasBrowserFS && (
                <div className="flex items-start gap-2">
                  <Check className="mt-1 h-3 w-3 shrink-0 text-success-vivid" />
                  <span>Select Thinking Space Folder works without any server — your browser reads files directly</span>
                </div>
              )}

              <p className="pt-1 text-foreground/80">Humans are beautiful.</p>
            </div>
          </details>
        </div>
      </div>
      </div>
    </div>
  )
}
