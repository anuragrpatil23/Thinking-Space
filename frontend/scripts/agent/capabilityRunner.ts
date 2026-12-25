// The entry of `thinkspc`: takes one command, carries it out through
// capabilityRouterOrch and prints the answer.

import './quickIndexedDb'
import 'fake-indexeddb/auto'

import { statSync } from 'node:fs'
import * as path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { createDrawingToolsBlock } from '../../src/services/orchestrators/drawingToolsBlock'
import { registerDrawingToolsBlock } from '../../src/services/lego_blocks/units/drawingCapabilityBlock'
import { listCapabilitiesOrch } from '../../src/services/orchestrators/capabilityRegistryOrch'
import { invokeCapabilityOrch, type CapabilityInvokeRequest } from '../../src/services/orchestrators/capabilityRouterOrch'
import { ORGANIZER_CAPABILITIES } from '../../src/services/orchestrators/organizerCapabilitiesOrch'
import { TASK_CAPABILITIES } from '../../src/services/orchestrators/taskCapabilitiesOrch'
import { fullSync, incrementalSync } from '../../src/services/orchestrators/vaultSyncOrch'
import { asRecord, resolveOutputFormat, writeJson, writeOutput, writeText } from './answerText'
import { outputFlagFirst } from './checkedFlags'
import { buildCLIInvokePayload, materializeFileBackedInputs, resolveCommandShortcut, type InvokePayload } from './commandLineArgs'
import { renderCapabilityHelp, renderRunnerHelp } from './commandHelp'
import { leanAnswer } from './leanAnswer'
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
  const { format: outputFormat, verbosity: outputVerbosity, isWhole, args } = resolveOutputFormat(outputFlagFirst(process.argv.slice(2)))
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
    if (!printLines(answer, outputFormat)) writeOutput(outputFormat === 'json' && !isWhole ? leanAnswer(answer) : answer, outputFormat, 'invoke', outputVerbosity)
    // What was refused must not look done to the command after it. `invoke` alone ends with 0 all the same: whoever
    // sends it a payload reads the answer, and the app takes any other end for a runner that broke.
    if (asRecord(answer)?.ok !== true) process.exitCode = 1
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
  // A folder that is not there was an empty vault: "no notes", and a new one made on writing
  if (!statSync(payload.vaultRoot, { throwIfNoEntry: false })?.isDirectory()) throw new Error(`There is no vault at ${payload.vaultRoot}. Which one is meant is said by THINKSPC_VAULT_ROOT, else by the app.`)
  // Not for who asks the notes index nothing: a note, a todo and So Far are read from their files
  if (!asksIndex(payload.request.capability)) return invokeCapabilityOrch(payload.request, { fs })
  // The index is kept on disk between two runs, with each
  // note's time and size, so only the notes that changed since are read; without one the whole vault is, once.
  // Never only the project asked for: a parent in another one was not found, and nothing could be kept.
  const changed = await loadNotesIndex(payload.vaultRoot, fs)
  const result = await invokeCapabilityOrch(payload.request, { fs })
  if (changed || changesNodes(payload.request.capability)) {
    await saveCliCache(payload.vaultRoot).catch((err) => {
      console.warn(`[cli-cache] save failed: ${err instanceof Error ? err.message : String(err)}`)
    })
  }
  return result
}

/** Brings the notes index in step with the vault; says whether what is kept of it has to be kept anew. */
async function loadNotesIndex(vaultRoot: string, fs: NodeVaultFS): Promise<boolean> {
  const loaded = await tryLoadCliCache(vaultRoot)
  const { parsedNodes, skippedFiles, deletedNodes, errors } = loaded ? await incrementalSync(0, fs) : await fullSync(fs)
  const unread = errors.filter(({ keyConflict }) => !keyConflict)
  if (unread.length > 0) writeCLIWarnings([`${unread.length} notes could not be read and are missing here, first ${unread[0].path}: ${unread[0].error}`])
  return !loaded || parsedNodes + skippedFiles + deletedNodes > 0
}

const INDEX_CAPABILITIES: Record<string, { readOnly: boolean; destructive?: true }> = { ...ORGANIZER_CAPABILITIES, ...TASK_CAPABILITIES }

/** Whether it writes to the nodes the index holds, so that what is kept of the index has to be kept anew. Not for a
 *  delete: the note stays, and the next command has it again, as the app does. */
const changesNodes = (capability: string): boolean => INDEX_CAPABILITIES[capability]?.readOnly === false && !INDEX_CAPABILITIES[capability].destructive

/** The hierarchy, and what makes a note whose key nobody else may have or looks for the one of the day. */
const asksIndex = (capability: string): boolean => capability in INDEX_CAPABILITIES || capability === 'thoughts.create' || capability === 'daily.log_insight'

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
