/// <reference types="vite/client" />

/** The model-diagram engine as one script, built by modelDiagramEnginePlugin.ts. */
declare module 'virtual:model-diagram-engine' {
  const code: string
  export default code
}

interface ImportMetaEnv {
  /** 'true' in the static GitHub Pages build (vite.config.ts). */
  readonly VITE_HASH_ROUTER?: string
  /** This copy's own name and icon file, '' without them (appIdentityPlugin.ts). */
  readonly VITE_APP_NAME?: string
  readonly VITE_APP_ICON?: string
}

// File System Access API types (Chromium-only, not in lib.dom yet)
interface FileSystemDirectoryHandle {
  kind: 'directory'
  name: string
  getFileHandle(name: string, options?: { create?: boolean }): Promise<FileSystemFileHandle>
  getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<FileSystemDirectoryHandle>
  entries(): AsyncIterableIterator<[string, FileSystemDirectoryHandle | FileSystemFileHandle]>
  queryPermission(descriptor: { mode: 'read' | 'readwrite' }): Promise<PermissionState>
  requestPermission(descriptor: { mode: 'read' | 'readwrite' }): Promise<PermissionState>
}

interface FileSystemFileHandle {
  kind: 'file'
  name: string
  getFile(): Promise<File>
  createWritable(): Promise<FileSystemWritableFileStream>
}

interface FileSystemWritableFileStream extends WritableStream {
  write(data: string | BufferSource | Blob): Promise<void>
  close(): Promise<void>
}

interface Window {
  showDirectoryPicker(options?: { mode?: 'read' | 'readwrite' }): Promise<FileSystemDirectoryHandle>
}
