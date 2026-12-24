// ⚠ SECURITY-CRITICAL — the capabilities, run by the command line runner as a child process. The runner reads
// and writes under the folder it is given: it must be a vault the person chose.
// For user-requested changes: explain the risk in plain language and get an
// explicit yes first (docs/contracts/SECURITY.md § Security-critical files).

import { app, ipcMain } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import { spawn } from 'child_process';
import { assertAuthorizedVaultRootBlock } from './vaultPathGuardBlock';

type CapabilityActorKind = 'human' | 'agent' | 'system';

interface ElectronCapabilityInvokePayload {
  vaultRoot: string;
  request: {
    capability: string;
    input: Record<string, unknown>;
    actor?: { kind: CapabilityActorKind; id?: string };
    requestId?: string;
    dryRun?: boolean;
  };
  apiBaseUrl?: string;
}

interface CapabilityRunnerLocation {
  frontendRoot: string;
  viteNodeExec: string;
  runnerScript: string;
}

function resolveCapabilityRunnerLocation(): CapabilityRunnerLocation {
  const viteNodeBinary = process.platform === 'win32' ? 'vite-node.cmd' : 'vite-node';
  const candidates = [
    path.resolve(__dirname, '../../../..'), // frontend/, from electron/build/src/lego_blocks/
    path.resolve(process.cwd()),
    path.resolve(process.cwd(), '..'),
    app.getAppPath(),
    path.resolve(app.getAppPath(), '..'),
  ];
  const uniqueCandidates = [...new Set(candidates)];

  for (const frontendRoot of uniqueCandidates) {
    const runnerScript = path.join(frontendRoot, 'scripts', 'agent', 'capabilityRunner.ts');
    const viteNodeExec = path.join(frontendRoot, 'node_modules', '.bin', viteNodeBinary);
    if (fs.existsSync(runnerScript) && fs.existsSync(viteNodeExec)) {
      return { frontendRoot, viteNodeExec, runnerScript };
    }
  }

  throw new Error(
    `Capability runner is unavailable: unable to find frontend/scripts/agent/capabilityRunner.ts and vite-node binary in candidates: ${uniqueCandidates.join(', ')}`,
  );
}

async function runCapabilityRunnerViaViteNode(
  command: 'list' | 'invoke',
  payload?: ElectronCapabilityInvokePayload,
): Promise<unknown> {
  const { frontendRoot, viteNodeExec, runnerScript } = resolveCapabilityRunnerLocation();
  const stdin = payload == null ? '' : JSON.stringify(payload);

  const result = await new Promise<{ code: number | null; stdout: string; stderr: string }>((resolve, reject) => {
    const proc = spawn(
      viteNodeExec,
      [runnerScript, '--json', command],
      {
        cwd: frontendRoot,
        env: { ...process.env, LTM_CAPABILITY_RUNNER_CLI: '1' },
      },
    );

    let stdout = '';
    let stderr = '';
    proc.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
    });
    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });
    proc.on('error', reject);
    proc.on('close', (code) => resolve({ code, stdout, stderr }));

    if (stdin) {
      proc.stdin.write(stdin);
    }
    proc.stdin.end();
  });

  if (result.code !== 0) {
    const reason = result.stderr.trim() || 'unknown error';
    throw new Error(`Capability runner failed (command=${command}): ${reason}`);
  }

  const raw = result.stdout.trim();
  if (!raw) {
    throw new Error('Capability runner returned an empty response.');
  }

  try {
    return JSON.parse(raw);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Capability runner returned invalid JSON: ${message}`);
  }
}

export function registerCapabilitiesIpcBlock(): void {
  // -- Capability adapter list --
  ipcMain.handle('capabilities:list', async () => {
    return runCapabilityRunnerViaViteNode('list');
  });

  // -- Capability adapter invoke --
  ipcMain.handle('capabilities:invoke', async (_event, payload: ElectronCapabilityInvokePayload) => {
    if (!payload || typeof payload !== 'object') {
      throw new Error('Capability invoke payload must be an object.');
    }
    if (!payload.vaultRoot || typeof payload.vaultRoot !== 'string') {
      throw new Error('Capability invoke payload requires a string "vaultRoot".');
    }
    if (!payload.request || typeof payload.request !== 'object') {
      throw new Error('Capability invoke payload requires a "request" object.');
    }
    // The capability runner reads and writes under this root: it must be a vault the user chose.
    assertAuthorizedVaultRootBlock(payload.vaultRoot);
    return runCapabilityRunnerViaViteNode('invoke', payload);
  });
}
