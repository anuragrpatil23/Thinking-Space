import type { ProblemBlock } from '@/services/lego_blocks/units/problemsTypesBlock'

/** `main` runs the app, `page` is what one sees, `web` a site shown in it, `started` a program the app started. */
export interface DebugPartBlock {
  pid: number
  kind: 'main' | 'page' | 'web' | 'graphics' | 'network' | 'helper' | 'started'
  name: string | null
  memoryBytes: number
  /** The most it ever held since it started. */
  peakBytes: number | null
  cpuPercent: number
  threads: number | null
}

export interface DebugDiskGroupBlock {
  id: 'web' | 'index' | 'app' | 'code' | 'logs' | 'other' | 'vault'
  bytes: number
  /** The folders in it, the largest first. In `web` the name is that of the site's storage (`webSiteBlock.partition` without `persist:`). */
  items: Array<{ name: string; bytes: number }>
}

/** What the desktop app's main process answers the debug panel (electron/src/lego_blocks/debugMetricsBlock.ts). */
export interface DebugHostSnapshotBlock {
  appCpuPercent: number
  memoryBytes: number
  /** False where only an estimate is to be had (not a Mac). */
  isMemoryExact: boolean
  parts: DebugPartBlock[]
  threadCount: number | null
  logicalCpuCount: number
  gpuRenderer: string | null
  gpuModel: string | null
  gpuFeatureStatus: Record<string, string>
  /** Null until it was counted, which takes some seconds. */
  disk: { readAt: number; groups: DebugDiskGroupBlock[] } | null
  /** The latest of the error log and crash reports (Settings, About). Null while main keeps no log. */
  problems?: ProblemBlock[] | null
}
