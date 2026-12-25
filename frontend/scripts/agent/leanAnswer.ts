// What an answer leaves out when nobody asked for all of it (`--json`, `--full`): every session reads what a
// command prints, and pays for it. Left out is what says nothing (empty fields, the caller's own name and ids of
// the call), what stands in the answer twice, and what the caller has just sent.

import { asRecord } from './answerText'

type Fields = Record<string, unknown>

const saysNothing = (value: unknown): boolean => value === '' || value === undefined || (Array.isArray(value) && value.length === 0)

/** `searchText` is the title, the tags and the first words once more, in small letters. */
function leanNode(node: unknown): unknown {
  const fields = asRecord(node)
  if (!fields || !('uuid' in fields)) return node
  const { id: _id, searchText: _searchText, metadataText: _metadataText, metadataKeys: _metadataKeys, ...rest } = fields
  return Object.fromEntries(Object.entries(rest).filter(([, value]) => !saysNothing(value)))
}

/** A sitting holds every session's whole digest and every file it read: hundreds of lines for each. Here, what it was and which sessions. */
function leanChain(chain: unknown): unknown {
  const fields = asRecord(chain)
  if (!fields || !Array.isArray(fields.sessions)) return chain
  const { projectId: _projectId, filesRead: _filesRead, filesWritten, ...rest } = fields
  return {
    ...rest,
    filesWritten: Array.isArray(filesWritten) ? filesWritten.length : 0,
    sessions: fields.sessions.map(session => ({ sessionId: asRecord(session)?.sessionId, title: asRecord(session)?.title })),
  }
}

function leanData(capability: unknown, data: Fields): Fields {
  const lean = { ...data }
  if (Array.isArray(lean.nodes)) lean.nodes = lean.nodes.map(leanNode)
  if (lean.node) lean.node = leanNode(lean.node)
  if (Array.isArray(lean.chains)) lean.chains = lean.chains.map(leanChain)
  const line = asRecord(lean.undertaking)
  if (line && Array.isArray(line.chains)) lean.undertaking = { ...line, chains: line.chains.map(leanChain) }
  if (capability === 'read_note') delete lean.raw
  if (capability === 'write_note') delete lean.body
  return lean
}

export function leanAnswer(answer: unknown): unknown {
  const whole = asRecord(answer)
  if (!whole || typeof whole.capability !== 'string') return answer
  const { requestId: _requestId, auditId: _auditId, actor: _actor, dryRun, warnings, data, ...rest } = whole
  const fields = asRecord(data)
  return {
    ...rest,
    ...(dryRun ? { dryRun } : {}),
    ...(saysNothing(warnings) ? {} : { warnings }),
    ...(data === undefined ? {} : { data: fields ? leanData(whole.capability, fields) : data }),
  }
}
