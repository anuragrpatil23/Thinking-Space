import { execFile } from 'child_process';
import { app, webContents } from 'electron';
import * as os from 'os';
import { appDiskUseBlock, type AppDiskUseBlock } from './appDiskUseBlock';
import { resolveChildCwdBlock } from './childProcessCwdBlock';
import { readProblemsBlock } from './problemsBlock';
import { readPartMemoryBlock, readStartedProgramsBlock } from './processMemoryBlock';

/** `main` runs the app, `page` is what one sees, `web` a site shown in it, `started` a program the app started. */
export type DebugPartKindBlock = 'main' | 'page' | 'web' | 'graphics' | 'network' | 'helper' | 'started';

export interface DebugPartBlock {
  pid: number;
  kind: DebugPartKindBlock;
  /** The site's host, the helper's or the program's own name; null where the kind says it all. */
  name: string | null;
  memoryBytes: number;
  /** The most it ever held since it started. Null where nobody counts it. */
  peakBytes: number | null;
  cpuPercent: number;
  threads: number | null;
}

export interface DebugPerformanceSnapshotBlock {
  appCpuPercent: number;
  /** Every part and started program together. */
  memoryBytes: number;
  /** False where only Electron's estimate is to be had (not a Mac): shared code is in it once for each part. */
  isMemoryExact: boolean;
  parts: DebugPartBlock[];
  threadCount: number | null;
  logicalCpuCount: number;
  gpuRenderer: string | null;
  gpuModel: string | null;
  gpuFeatureStatus: Record<string, string>;
  /** Null until it was counted: that takes some seconds, and nobody waits for it. */
  disk: AppDiskUseBlock | null;
  /** The latest of the error log and crash reports, for Settings, About. Null while there is no log. */
  problems: ReturnType<typeof readProblemsBlock>;
}

type ThreadCountMapBlock = Record<number, number>;

let gpuDetailsPromiseBlock: Promise<{ gpuRenderer: string | null; gpuModel: string | null }> | null = null;

function readStringBlock(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

function readRecordBlock(value: unknown): Record<string, unknown> | null {
  return value != null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function kilobytesToBytesBlock(value: number | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) ? value * 1024 : 0;
}

function roundMetricBlock(value: number | undefined): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.round(value * 10) / 10
    : 0;
}

function readGpuFeatureStatusBlock(): Record<string, string> {
  const raw = app.getGPUFeatureStatus() as unknown as Record<string, unknown>;
  const entries = Object.entries(raw)
    .filter(([, value]) => typeof value === 'string')
    .map(([key, value]) => [key, String(value)]);
  return Object.fromEntries(entries);
}

async function readGpuDetailsBlock(): Promise<{ gpuRenderer: string | null; gpuModel: string | null }> {
  if (!gpuDetailsPromiseBlock) {
    gpuDetailsPromiseBlock = app.getGPUInfo('basic')
      .then((raw) => {
        const info = readRecordBlock(raw);
        const aux = readRecordBlock(info?.auxAttributes);
        const gpuDevices = Array.isArray(info?.gpuDevice) ? info?.gpuDevice : [];
        const primaryGpu = gpuDevices
          .map(device => readRecordBlock(device))
          .find(device => device && device.active !== false)
          ?? gpuDevices.map(device => readRecordBlock(device)).find(Boolean)
          ?? null;

        return {
          gpuRenderer:
            readStringBlock(aux?.glRenderer)
            ?? readStringBlock(aux?.gl_renderer)
            ?? readStringBlock(aux?.glVendor)
            ?? null,
          gpuModel:
            readStringBlock(primaryGpu?.deviceString)
            ?? readStringBlock(primaryGpu?.vendorString)
            ?? readStringBlock(info?.modelName)
            ?? null,
        };
      })
      .catch(() => ({ gpuRenderer: null, gpuModel: null }));
  }
  return gpuDetailsPromiseBlock;
}

function readThreadCountsForDarwinBlock(pids: number[]): Promise<ThreadCountMapBlock> {
  if (pids.length === 0) return Promise.resolve({});

  return new Promise((resolve) => {
    execFile('ps', ['-M', '-o', 'pid=', '-p', pids.join(',')], { cwd: resolveChildCwdBlock(), timeout: 2_000 }, (error, stdout) => {
      if (error) {
        resolve({});
        return;
      }

      const counts: ThreadCountMapBlock = {};
      for (const line of stdout.split('\n')) {
        const pid = Number.parseInt(line.trim(), 10);
        if (!Number.isFinite(pid)) continue;
        counts[pid] = (counts[pid] ?? 0) + 1;
      }
      resolve(counts);
    });
  });
}

function readThreadCountsForLinuxBlock(pids: number[]): Promise<ThreadCountMapBlock> {
  if (pids.length === 0) return Promise.resolve({});

  return new Promise((resolve) => {
    execFile('ps', ['-o', 'pid=,nlwp=', '-p', pids.join(',')], { cwd: resolveChildCwdBlock(), timeout: 2_000 }, (error, stdout) => {
      if (error) {
        resolve({});
        return;
      }

      const counts: ThreadCountMapBlock = {};
      for (const line of stdout.split('\n')) {
        const [pidRaw, threadRaw] = line.trim().split(/\s+/);
        const pid = Number.parseInt(pidRaw ?? '', 10);
        const threads = Number.parseInt(threadRaw ?? '', 10);
        if (!Number.isFinite(pid) || !Number.isFinite(threads)) continue;
        counts[pid] = threads;
      }
      resolve(counts);
    });
  });
}

async function readThreadCountsBlock(pids: number[]): Promise<ThreadCountMapBlock> {
  if (process.platform === 'darwin') return readThreadCountsForDarwinBlock(pids);
  if (process.platform === 'linux') return readThreadCountsForLinuxBlock(pids);
  return {};
}

/** The host of the site each web view's process shows. */
function webHostsBlock(): Map<number, string> {
  const hosts = new Map<number, string>();
  for (const each of webContents.getAllWebContents()) {
    try { if (each.getType() === 'webview') hosts.set(each.getOSProcessId(), new URL(each.getURL()).host || 'a page of yours'); } catch { /* closing, or nowhere yet */ }
  }
  return hosts;
}

function partOf(metric: Electron.ProcessMetric, webHosts: Map<number, string>): Pick<DebugPartBlock, 'kind' | 'name'> {
  if (metric.type === 'Browser') return { kind: 'main', name: null };
  if (metric.type === 'GPU') return { kind: 'graphics', name: null };
  if (metric.type === 'Tab') {
    const host = webHosts.get(metric.pid);
    return host ? { kind: 'web', name: host } : { kind: 'page', name: null };
  }
  const name = readStringBlock(metric.name) ?? readStringBlock(metric.serviceName) ?? metric.type;
  return /network/i.test(name) ? { kind: 'network', name: null } : { kind: 'helper', name };
}

export async function readDebugPerformanceSnapshotBlock(): Promise<DebugPerformanceSnapshotBlock> {
  const metrics = app.getAppMetrics().filter(({ pid }) => Number.isFinite(pid));
  const own = new Set(metrics.map(({ pid }) => pid));
  const started = await readStartedProgramsBlock(own);
  const [gpuDetails, threadCounts, memory] = await Promise.all([
    readGpuDetailsBlock(),
    readThreadCountsBlock([...own]),
    readPartMemoryBlock([...own, ...started.map(({ pid }) => pid)]),
  ]);
  const webHosts = webHostsBlock();
  const parts: DebugPartBlock[] = [
    ...metrics.map((metric) => ({
      pid: metric.pid,
      ...partOf(metric, webHosts),
      memoryBytes: memory?.get(metric.pid)?.bytes ?? kilobytesToBytesBlock(metric.memory.workingSetSize),
      peakBytes: memory?.get(metric.pid)?.peakBytes ?? null,
      cpuPercent: roundMetricBlock(metric.cpu.percentCPUUsage),
      threads: threadCounts[metric.pid] ?? null,
    })),
    ...started.map(({ pid, name, bytes, cpuPercent }) => ({
      pid, kind: 'started' as const, name, memoryBytes: memory?.get(pid)?.bytes ?? bytes, peakBytes: memory?.get(pid)?.peakBytes ?? null, cpuPercent: roundMetricBlock(cpuPercent), threads: null,
    })),
  ].sort((left, right) => right.memoryBytes - left.memoryBytes);

  return {
    appCpuPercent: roundMetricBlock(parts.reduce((sum, part) => sum + part.cpuPercent, 0)),
    memoryBytes: parts.reduce((sum, part) => sum + part.memoryBytes, 0),
    isMemoryExact: memory !== null && metrics.every(({ pid }) => memory.has(pid)),
    parts,
    threadCount: Object.keys(threadCounts).length > 0 ? parts.reduce((sum, part) => sum + (part.threads ?? 0), 0) : null,
    logicalCpuCount: os.cpus().length,
    gpuRenderer: gpuDetails.gpuRenderer,
    gpuModel: gpuDetails.gpuModel,
    gpuFeatureStatus: readGpuFeatureStatusBlock(),
    disk: appDiskUseBlock(),
    problems: readProblemsBlock(),
  };
}
