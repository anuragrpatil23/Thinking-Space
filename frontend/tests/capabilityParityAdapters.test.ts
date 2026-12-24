// First, so Dexie finds an IndexedDB when it loads.
import 'fake-indexeddb/auto'
import * as fakeIdbModule from 'fake-indexeddb'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { fileURLToPath } from 'node:url'
import os from 'node:os'
import path from 'node:path'
import fs from 'node:fs/promises'
import { readFileSync } from 'node:fs'

import { runCapabilityRunnerCommand } from '../scripts/agent/capabilityRunner'
import { NodeVaultFS } from '../scripts/agent/nodeVaultFs'
import { fullSync } from '@/services/orchestrators/vaultSyncOrch'
import { deleteDb } from '@/services/lego_blocks/integrations/dbBlock'
// Loaded once with the file, not inside a test's setup, which has 10 seconds on a busy machine.
import * as capabilityRouterModule from '@/services/orchestrators/capabilityRouterOrch'

interface ParityFixture {
  id: string
  request: {
    capability: string
    input: Record<string, unknown>
    actor?: { kind: 'human' | 'agent' | 'system'; id?: string }
    requestId?: string
    dryRun?: boolean
  }
}

let capabilityOrch: typeof import('@/services/orchestrators/capabilityRouterOrch') | null = null

beforeEach(() => {
  globalThis.indexedDB = fakeIdbModule.default
  globalThis.IDBKeyRange = fakeIdbModule.IDBKeyRange as any
  capabilityOrch = capabilityRouterModule
})

afterEach(async () => {
  const { deleteDb } = await import('@/services/lego_blocks/integrations/dbBlock')
  await deleteDb()
})

// One test per fixture: each copies the vault twice and syncs it twice, so all of them in one test
// passed its time limit on a busy machine, and a failure did not say which fixture.
const FIXTURES = loadFixtures()
const FIXTURE_VAULT_ROOT = path.resolve(fileURLToPath(new URL('../../test-fixtures/vault', import.meta.url)))

describe('capability parity across frontend router and runner adapter', () => {
  it.each(FIXTURES.map(fixture => [fixture.id, fixture] as const))('keeps fixture responses equivalent: %s', async (_id, fixture) => {
    const routerVaultRoot = await cloneFixtureVault(FIXTURE_VAULT_ROOT)
    const runnerVaultRoot = await cloneFixtureVault(FIXTURE_VAULT_ROOT)
    try {
      const localFs = new NodeVaultFS(routerVaultRoot)
      await deleteDb()
      await fullSync(localFs)
      const routerResponse = await capabilityOrch!.invokeCapabilityOrch(fixture.request as any, { fs: localFs })

      await deleteDb()
      const runnerResponse = await runCapabilityRunnerCommand('invoke', {
        vaultRoot: runnerVaultRoot,
        request: fixture.request as any,
      }) as any

      expect(normalizeResponse(runnerResponse), fixture.id).toEqual(normalizeResponse(routerResponse))
    } finally {
      await fs.rm(routerVaultRoot, { recursive: true, force: true })
      await fs.rm(runnerVaultRoot, { recursive: true, force: true })
    }
  })
})

function loadFixtures(): ParityFixture[] {
  const fixturePath = path.resolve(
    fileURLToPath(new URL('../../tests/fixtures/capability_parity_fixtures.json', import.meta.url)),
  )
  return JSON.parse(readFileSync(fixturePath, 'utf-8')) as ParityFixture[]
}

function normalizeResponse(value: unknown): unknown {
  return stripDynamicFields(value)
}

function stripDynamicFields(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(item => stripDynamicFields(item))
  if (!value || typeof value !== 'object') return value

  const record = value as Record<string, unknown>
  const out: Record<string, unknown> = {}
  for (const [key, inner] of Object.entries(record)) {
    if (key === 'requestId' || key === 'auditId') continue
    if (key === 'id') continue
    if (key === 'updatedAt' || key === 'updated_at') continue
    out[key] = stripDynamicFields(inner)
  }
  return out
}

async function cloneFixtureVault(sourceRoot: string): Promise<string> {
  const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'ltm-cap-parity-'))
  await fs.cp(sourceRoot, tempRoot, { recursive: true })
  return tempRoot
}
