import { startActivity } from '@/services/lego_blocks/units/backgroundActivityBlock'
import type { CapabilityActor } from '@/services/lego_blocks/units/capabilityAreaBlock'
import { getStoredVaultRoot } from '@/services/lego_blocks/units/storageKeyBlock'
import { createCapabilityInputHash, writeCapabilityAuditEntry } from '@/services/lego_blocks/integrations/capabilityAuditLogBlock'
import { getCapabilityFeatureFlags } from '@/services/lego_blocks/integrations/capabilityFeatureFlagsBlock'
import { validateCapabilityPolicy } from '@/services/lego_blocks/integrations/capabilityPolicyBlock'
import {
  getVaultFS,
  peekVaultFSInstance,
  resetVaultFSInstance,
  setVaultFSInstance,
  type VaultFS,
} from '@/services/lego_blocks/integrations/fsBlock'
import { getCapabilityOrch, type CapabilityDefinition, type CapabilityInputMap, type CapabilityName, type CapabilityOutputMap } from './capabilityRegistryOrch'

// Carries out one capability, whoever asks: the app, an agent, the command line.
// Policy, dry run, audit log and the answer's form are here, the same for all;
// what each one does is in its area's file (`…CapabilitiesOrch.ts`).

export interface CapabilityInvokeRequest<Name extends CapabilityName = CapabilityName> {
  capability: Name
  input: CapabilityInputMap[Name]
  actor?: CapabilityActor
  requestId?: string
  dryRun?: boolean
}

export interface CapabilityInvokeSuccess<Name extends CapabilityName> {
  ok: true
  capability: Name
  requestId: string
  actor: CapabilityActor
  dryRun: boolean
  auditId: string
  warnings: string[]
  data: CapabilityOutputMap[Name]
}

export interface CapabilityInvokeFailure<Name extends CapabilityName> {
  ok: false
  capability: Name
  requestId: string
  actor: CapabilityActor
  dryRun: boolean
  auditId: string
  warnings: string[]
  error: {
    code: 'CAPABILITY_VALIDATION_FAILED' | 'CAPABILITY_NOT_FOUND' | 'CAPABILITY_EXECUTION_FAILED' | 'CAPABILITY_DRY_RUN_UNSUPPORTED'
    message: string
  }
}

export type CapabilityInvokeResponse<Name extends CapabilityName> =
  | CapabilityInvokeSuccess<Name>
  | CapabilityInvokeFailure<Name>

const DEFAULT_ACTOR: CapabilityActor = {
  kind: 'human',
  id: 'ui.unknown',
}

export interface CapabilityListAdapterResponse {
  ok: boolean
  capabilities?: CapabilityDefinition[]
}

export async function listCapabilitiesViaElectronAdapterOrch(): Promise<CapabilityListAdapterResponse> {
  if (!window.electronAPI?.isElectron) {
    throw new Error('Electron capability adapter is only available in Electron runtime.')
  }
  if (!window.electronAPI.capabilitiesList) {
    throw new Error('Electron capability adapter IPC is unavailable in preload.')
  }
  const response = await window.electronAPI.capabilitiesList()
  return response as CapabilityListAdapterResponse
}

export async function invokeCapabilityViaElectronAdapterOrch<Name extends CapabilityName>(
  request: CapabilityInvokeRequest<Name>,
): Promise<CapabilityInvokeResponse<Name>> {
  if (!window.electronAPI?.isElectron) {
    throw new Error('Electron capability adapter is only available in Electron runtime.')
  }
  if (!window.electronAPI.capabilitiesInvoke) {
    throw new Error('Electron capability adapter IPC is unavailable in preload.')
  }

  const vaultRoot = getStoredVaultRoot()
  if (!vaultRoot) {
    throw new Error('Vault root not configured')
  }

  const response = await window.electronAPI.capabilitiesInvoke({
    vaultRoot,
    request: request as unknown as {
      capability: string
      input: Record<string, unknown>
      actor?: { kind: 'human' | 'agent' | 'system'; id?: string }
      requestId?: string
      dryRun?: boolean
    },
  })
  return response as CapabilityInvokeResponse<Name>
}

export async function invokeCapabilityOrch<Name extends CapabilityName>(
  request: CapabilityInvokeRequest<Name>,
  options?: { fs?: VaultFS },
): Promise<CapabilityInvokeResponse<Name>> {
  const { capability, input } = request
  const envelope = {
    capability,
    requestId: request.requestId || createId('cap'),
    actor: request.actor ?? DEFAULT_ACTOR,
    dryRun: !!request.dryRun,
    auditId: createId('audit'),
    warnings: [] as string[],
  }
  const { actor, dryRun, warnings } = envelope
  const fs = options?.fs
  const entry = getCapabilityOrch(capability)

  const activity = startActivity({
    kind: 'capability',
    label: entry?.label ?? `Running ${capability}…`,
    detail: dryRun ? 'Dry run' : undefined,
  })

  // When the caller supplies an fs, point the singleton at it for the duration
  // of this invoke. Most capabilities thread `fs` down explicitly, but several
  // orchestrators (thoughts.create, todos.toggle, the ai_activity blocks) reach
  // for `getVaultFS()` instead — which outside a browser hands back the web
  // fallback and fails, or worse returns empty. The CLI and the parity harness
  // both supply an fs precisely because the singleton is not the right answer
  // there; honoring it here is what makes those two paths agree.
  //
  // Restored in the finally: the parity harness runs two adapters against two
  // temp vaults in one process, so a singleton left pointing at a since-deleted
  // vault breaks the next call.
  const previousFs = peekVaultFSInstance()
  if (fs) setVaultFSInstance(fs)

  const succeed = async (data: CapabilityOutputMap[Name]): Promise<CapabilityInvokeSuccess<Name>> => {
    await auditCapability(envelope, input, { ok: true, touchedPaths: entry?.touched?.(data) }, fs)
    return { ok: true, ...envelope, data }
  }
  const fail = async (
    code: CapabilityInvokeFailure<Name>['error']['code'],
    message: string,
  ): Promise<CapabilityInvokeFailure<Name>> => {
    await auditCapability(envelope, input, { ok: false, errorCode: code, errorMessage: message }, fs)
    return { ok: false, ...envelope, error: { code, message } }
  }

  try {
    if (!entry) return await fail('CAPABILITY_NOT_FOUND', `Unknown capability: ${capability}`)

    if (actor.kind === 'agent' && !getCapabilityFeatureFlags().agent_capabilities_enabled) {
      throw new Error('Agent capabilities are disabled by feature flag.')
    }
    validateCapabilityPolicy({ capability, does: entry, input, actor })

    // A write asked for as a dry run never goes on to `run`: it is previewed or refused.
    if (dryRun && !entry.readOnly) {
      if (!entry.preview) return await fail('CAPABILITY_DRY_RUN_UNSUPPORTED', `Dry-run is not implemented for ${capability}.`)
      const preview = await entry.preview(input)
      warnings.push('Dry-run preview only. No files were modified.')
      return await succeed(preview)
    }

    return await succeed(await entry.run(input, fs))
  } catch (error) {
    return await fail('CAPABILITY_EXECUTION_FAILED', error instanceof Error ? error.message : String(error))
  } finally {
    activity.end()
    if (fs) {
      if (previousFs) setVaultFSInstance(previousFs)
      else resetVaultFSInstance()
    }
  }
}

export async function invokeCapabilityOrThrow<Name extends CapabilityName>(
  request: CapabilityInvokeRequest<Name>,
  options?: { fs?: VaultFS },
): Promise<CapabilityOutputMap[Name]> {
  const response = await invokeCapabilityOrch(request, options)
  if (!response.ok) {
    throw new Error(response.error.message)
  }
  return response.data
}

function createId(kind: 'cap' | 'audit'): string {
  const rand = Math.random().toString(36).slice(2, 8)
  return `${kind}-${Date.now().toString(36)}-${rand}`
}

async function auditCapability(
  call: { auditId: string; requestId: string; capability: CapabilityName; actor: CapabilityActor; dryRun: boolean; warnings: string[] },
  input: unknown,
  outcome: { ok: boolean; touchedPaths?: string[]; errorCode?: string; errorMessage?: string },
  fs?: VaultFS,
): Promise<void> {
  try {
    await writeCapabilityAuditEntry({
      auditId: call.auditId,
      timestamp: new Date().toISOString(),
      requestId: call.requestId,
      capability: call.capability,
      actorKind: call.actor.kind,
      actorId: call.actor.id,
      dryRun: call.dryRun,
      ok: outcome.ok,
      inputHash: createCapabilityInputHash(input),
      touchedPaths: outcome.touchedPaths ?? [],
      warnings: call.warnings,
      errorCode: outcome.errorCode,
      errorMessage: outcome.errorMessage,
    }, fs ?? getVaultFS())
  } catch {
    // Audit logging must never break the primary capability flow.
  }
}
