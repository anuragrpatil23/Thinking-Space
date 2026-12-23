import type { ProblemBlock } from '@/services/lego_blocks/units/problemsTypesBlock'

/** What the desktop app's main process answers the debug panel (electron/src/lego_blocks/debugMetricsBlock.ts). */
export interface DebugHostSnapshotBlock {
  appCpuPercent: number
  appMemoryWorkingSetBytes: number
  appMemoryPeakWorkingSetBytes: number
  processCount: number
  threadCount: number | null
  browserProcessCount: number
  rendererProcessCount: number
  utilityProcessCount: number
  gpuProcessCount: number
  logicalCpuCount: number
  gpuProcessCpuPercent: number | null
  gpuProcessMemoryWorkingSetBytes: number | null
  gpuRenderer: string | null
  gpuModel: string | null
  gpuFeatureStatus: Record<string, string>
  topProcesses: Array<{
    pid: number
    type: string
    name: string | null
    serviceName: string | null
    cpuPercent: number
    idleWakeupsPerSecond: number
    workingSetBytes: number
    peakWorkingSetBytes: number
    threads: number | null
  }>
  /** The latest of the error log and crash reports (Settings, About). Null while main keeps no log. */
  problems?: ProblemBlock[] | null
}
