// The entry of `thinkspc`: takes one command, carries it out through
// capabilityRouterOrch and prints the answer.

import 'fake-indexeddb/auto'

import * as path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { createDrawingToolsBlock } from '../../src/services/lego_blocks/integrations/drawingToolsBlock'
import { registerDrawingToolsBlock } from '../../src/services/lego_blocks/units/drawingCapabilityBlock'
import { listCapabilitiesOrch } from '../../src/services/orchestrators/capabilityRegistryOrch'
import { invokeCapabilityOrch, type CapabilityInvokeRequest } from '../../src/services/orchestrators/capabilityRouterOrch'
import { ORGANIZER_CAPABILITIES } from '../../src/services/orchestrators/organizerCapabilitiesOrch'
import { TASK_CAPABILITIES } from '../../src/services/orchestrators/taskCapabilitiesOrch'
import { fullSync, incrementalSync } from '../../src/services/orchestrators/vaultSyncOrch'
import { asRecord, resolveOutputFormat, writeJson, writeOutput, writeText } from './answerText'
import { buildCLIInvokePayload, materializeFileBackedInputs, resolveCommandShortcut, type InvokePayload } from './commandLineArgs'
import { renderCapabilityHelp, renderRunnerHelp } from './commandHelp'
import { NodeVaultFS } from './nodeVaultFs'
import { saveCliCache, tryLoadCliCache } from './notesIndexSnapshot'
import { buildOrganizerContextFromArgs, looksLikeHttpUrl, renderOrganizerContextHelp, renderOrganizerContextOutput } from './organizerContext'
import { ensureRunnerEnvironment } from './runnerEnvironment'
import { isWordCommand, printGroupHelp, printLines, registerWordCommandTools } from './wordCommands'

function writeCLIWarnings(warnings: string[]): void {
  for (const warning of warnings) {
    process.stderr.write(`[thinkspc] ${warning}\n`)
  }
}

async function main(): Promise<void> {
  const { format: outputFormat, verbosity: outputVerbosity, args } = resolveOutputFormat(process.argv.slice(2))
  const command = args[0]

  if (!command || command === 'help' || command === '--help' || command === '-h') {
    writeText(renderRunnerHelp())
    return
  }

  if (command === 'list') {
    writeOutput(await runCapabilityRunnerCommand('list'), outputFormat, 'list', outputVerbosity)
    return
  }

  if (command === 'invoke') {
    const payload = await parseInvokePayload()
    writeOutput(await runCapabilityRunnerCommand('invoke', payload), outputFormat, 'invoke', outputVerbosity)
    return
  }

  if (command && looksLikeHttpUrl(command)) {
    const context = buildOrganizerContextFromArgs(['--url', command, ...args.slice(1)])
    if (outputFormat === 'json') {
      writeJson({
        ok: true,
        command: 'organizer.context',
        data: context,
      })
    } else {
      writeText(renderOrganizerContextOutput(context))
    }
    return
  }

  const shortcutResolution = resolveCommandShortcut(command, args.slice(1))
  writeCLIWarnings(shortcutResolution.warnings)
  const resolvedCommand = shortcutResolution.command
  const resolvedArgs = shortcutResolution.args

  if (resolvedCommand === 'organizer.context') {
    const cliArgs = resolvedArgs
    if (cliArgs.includes('--help') || cliArgs.includes('-h')) {
      writeText(renderOrganizerContextHelp())
      return
    }
    const context = buildOrganizerContextFromArgs(cliArgs)
    if (outputFormat === 'json') {
      writeJson({
        ok: true,
        command: 'organizer.context',
        data: context,
      })
    } else {
      writeText(renderOrganizerContextOutput(context))
    }
    return
  }

  // CLI-arg mode: treat argv[2] as a capability name
  if (listCapabilitiesOrch().some(capability => capability.name === resolvedCommand)) {
    const cliArgs = resolvedArgs
    if (cliArgs.includes('--help') || cliArgs.includes('-h')) {
      writeText(renderCapabilityHelp(resolvedCommand))
      return
    }
    const { payload, warnings } = buildCLIInvokePayload(resolvedCommand, cliArgs)

    // --text-stdin: read the --text value from stdin to avoid shell quoting issues
    const input = payload.request.input as Record<string, unknown>
    await materializeFileBackedInputs(input)
    if (input['text-stdin'] === true) {
      delete input['text-stdin']
      if (typeof input.text === 'string' && input.text.trim()) {
        throw new Error('Cannot combine --text-stdin with --text/--text-file.')
      }
      const stdinText = await readStdin()
      if (!stdinText.trim()) {
        throw new Error('--text-stdin was set but stdin was empty. Pipe text via stdin.')
      }
      input.text = stdinText.trim()
    }

    writeCLIWarnings(warnings)
    const answer = await runCapabilityRunnerCommand('invoke', payload)
    if (!printLines(answer, outputFormat)) writeOutput(answer, outputFormat, 'invoke', outputVerbosity)
    // a setting, a session or a tab's own that was refused must not look done to the command after it
    if (isWordCommand(resolvedCommand) && asRecord(answer)?.ok !== true) process.exitCode = 1
    return
  }

  if (printGroupHelp(resolvedCommand, listCapabilitiesOrch())) return

  throw new Error(`Unknown command: ${command ?? '<missing>'}. Use "list", "invoke", organizer shortcuts (e.g. search, claim, done), or a capability name (e.g. organizer.nodes.list_roots).`)
}

export async function runCapabilityRunnerCommand(
  command: 'list' | 'invoke',
  payload?: InvokePayload,
): Promise<unknown> {
  ensureRunnerEnvironment()

  if (command === 'list') {
    return {
      ok: true,
      capabilities: listCapabilitiesOrch(),
    }
  }

  if (!payload) {
    throw new Error('Invoke command requires payload.')
  }

  if (payload.apiBaseUrl) {
    ;(globalThis as any).__LTM_API_BASE__ = payload.apiBaseUrl
  }

  const fs = new NodeVaultFS(payload.vaultRoot)
  // a drawing, a skill, a setting, a session and a tab's own ask nothing of the organizer, so the vault is not read for them
  if (/^(drawing|skill)\./.test(payload.request.capability) || isWordCommand(payload.request.capability)) {
    registerWordCommandTools(payload.request.capability, path.resolve(payload.vaultRoot))
    registerDrawingToolsBlock(createDrawingToolsBlock(path.resolve(payload.vaultRoot)))
    return invokeCapabilityOrch(payload.request, { fs })
  }
  // So Far is kept in files of its own and none of its commands asks the notes index, which took minutes
  // to load after many files had moved (2026-12-23)
  if (payload.request.capability.startsWith('ai_activity.')) return invokeCapabilityOrch(payload.request, { fs })
  const isWrite = changesNodes(payload.request.capability)
  // Hydrate the organizer DB for every other capability — reads included. Search,
  // list, and get capabilities query IndexedDB, so skipping sync on reads
  // silently returns empty results. Two-phase sync keeps this fast:
  //   1. If a disk snapshot exists for this vault, hydrate the in-memory
  //      DB from it and run an incremental mtime-based sync — typical
  //      warm-run cost is < 1 s for an unchanged vault.
  //   2. Otherwise (cold start, vault changed, or snapshot missing) do a
  //      full sync. Scope it to the project root when the capability
  //      input supplies one so we don't pay for unrelated files.
  const projectRoot = extractProjectRootFromInput(payload.request.input)
  const loaded = await tryLoadCliCache(payload.vaultRoot)
  if (loaded) {
    await incrementalSync(loaded.lastSyncTimestamp, fs)
  } else {
    await fullSync(fs, projectRoot ? { rootPath: projectRoot } : undefined)
  }
  const result = await invokeCapabilityOrch(payload.request, { fs })
  // Persist the DB so the next CLI run starts warm: after writes, and after
  // an unscoped cold sync (a projectRoot-scoped sync would persist a partial
  // snapshot). Done after a successful invoke so errors don't corrupt the
  // cache. Snapshot save failures only get logged — they shouldn't break the
  // user-visible result.
  if (isWrite || (!loaded && !projectRoot)) {
    await saveCliCache(payload.vaultRoot).catch((err) => {
      console.warn(`[cli-cache] save failed: ${err instanceof Error ? err.message : String(err)}`)
    })
  }
  return result
}

/** Whether it writes to the nodes the index holds, so that what is kept of the index has to be kept anew. */
const changesNodes = (capability: string): boolean =>
  Object.entries({ ...ORGANIZER_CAPABILITIES, ...TASK_CAPABILITIES }).some(([name, { readOnly }]) => name === capability && !readOnly)

function extractProjectRootFromInput(input: unknown): string | undefined {
  if (!input || typeof input !== 'object') return undefined
  const value = (input as Record<string, unknown>).projectRoot
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

async function parseInvokePayload(): Promise<InvokePayload> {
  const stdin = await readStdin()
  if (!stdin.trim()) {
    throw new Error('Missing invoke payload in stdin.')
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(stdin)
  } catch (error) {
    throw new Error(`Invalid JSON payload: ${error instanceof Error ? error.message : String(error)}`)
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invoke payload must be a JSON object.')
  }

  const payload = parsed as Partial<InvokePayload>
  if (!payload.vaultRoot || typeof payload.vaultRoot !== 'string') {
    throw new Error('Invoke payload requires a string "vaultRoot".')
  }
  if (!payload.request || typeof payload.request !== 'object') {
    throw new Error('Invoke payload requires a "request" object.')
  }

  return {
    vaultRoot: payload.vaultRoot,
    request: payload.request as CapabilityInvokeRequest,
  }
}

async function readStdin(): Promise<string> {
  const chunks: Buffer[] = []
  for await (const chunk of process.stdin) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
  }
  return Buffer.concat(chunks).toString('utf-8')
}

const isDirectRun = (() => {
  if (process.env.LTM_CAPABILITY_RUNNER_CLI === '1') return true
  try {
    const current = fileURLToPath(import.meta.url)
    const currentName = path.basename(current)
    return process.argv.some(arg => arg.includes(currentName))
  } catch {
    return false
  }
})()

if (isDirectRun) {
  main().catch(error => {
    const message = error instanceof Error ? error.message : String(error)
    process.stderr.write(`${message}\n`)
    process.exit(1)
  })
}
