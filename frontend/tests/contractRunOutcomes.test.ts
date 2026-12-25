// Loaded with the file, where no time limit applies.
import '@/services/orchestrators/intelligenceOrch'
import { beforeEach, expect, it, vi } from 'vitest'
import type { IntelligenceRequest } from '@/services/lego_blocks/units/intelligence/intelligenceRequestBlock'
import { s } from '@/services/lego_blocks/units/intelligence/schemaBlock'

// Every way a run can end, as the caller gets it and as "AI engine and runs" lists it.

const asked: IntelligenceRequest[] = []
const kept = new Map<string, { taskId: string; cacheKey: string; valueJson: string }>()
let answer: Record<string, unknown> | Error = {}

const provider = {
  id: 'openai-compat' as const,
  isConfigured: () => true,
  availability: async () => ({ available: true, defaultModel: 'qwen3.8-27b', details: {} }),
  chat: async (request: IntelligenceRequest) => {
    asked.push(request)
    if (answer instanceof Error || answer instanceof DOMException) throw answer
    return {
      content: '{"title":"A walk"}', reasoning: 'hm', latencyMs: 7, finishReason: 'stop',
      providerModel: 'as-served', usage: { promptTokens: 3, completionTokens: 2 }, ...answer,
    }
  },
}

vi.mock('@/services/lego_blocks/integrations/intelligence/providerRegistryBlock', () => ({
  resolveProviderBlock: () => provider,
  listProvidersBlock: () => [provider],
}))
vi.mock('@/services/lego_blocks/integrations/intelligence/engineMonitorBlock', () => ({
  ensureEngineMonitorBlock: () => undefined,
  isEngineSupervisedBlock: () => false,
  waitForEngineReadyBlock: async () => ({ kind: 'ready' }),
}))
vi.mock('@/services/lego_blocks/integrations/intelligence/intelligenceCacheBlock', () => ({
  intelligenceCacheAvailableBlock: () => true,
  readIntelligenceCacheBlock: async (taskId: string, key: string) => kept.get(`${taskId}/${key}`) ?? null,
  writeIntelligenceCacheBlock: async (record: { taskId: string; cacheKey: string; valueJson: string }) => {
    kept.set(`${record.taskId}/${record.cacheKey}`, record)
    return true
  },
}))

/** That there was no answer is remembered beside them, and is none. */
const answersKept = () => [...kept.keys()].filter(key => !key.startsWith('outcome/useless|'))

const { runContract } = await import('@/services/orchestrators/intelligenceOrch')
const { clearTelemetryBlock, readTelemetryBlock } = await import('@/services/lego_blocks/units/intelligence/intelligenceTelemetryBlock')

const contract = {
  id: 'outcome',
  promptVersion: 3,
  outputSchema: s.object({ title: s.string() }),
  cacheKey: () => 'key',
  buildRequest: (input: { text: string }) => ({ system: 'sys', messages: [{ role: 'user' as const, content: input.text }], temperature: 0 }),
  finalize: (value: { title: string }) => (value.title === 'nothing' ? null : { value: value.title, meta: { from: 'test' } }),
}
const input = { text: 'hi', project: 'garden', date: '2026-12-01', title: 'Walks' }

/** What the caller got, and what was written down of the run (without its number and time). */
async function outcome(options: Record<string, unknown> = {}, text = 'hi') {
  const result = await runContract(contract as never, { ...input, text } as never, { model: 'qwen3.8-27b', priority: 'interactive', ...options } as never)
  const runs = readTelemetryBlock().map(({ id: _id, ts: _ts, ...entry }) => entry)
  return JSON.parse(JSON.stringify({ result, runs })) as { result: Record<string, unknown>; runs: Record<string, unknown>[] }
}

beforeEach(() => {
  asked.length = 0
  kept.clear()
  answer = {}
  clearTelemetryBlock()
  // A run that failed is timed here, not by the provider.
  vi.spyOn(performance, 'now').mockReturnValue(0)
})

it('a good answer', async () => {
  expect(await outcome()).toMatchInlineSnapshot(`
    {
      "result": {
        "cacheHit": false,
        "meta": {
          "from": "test",
          "reasoning": "off",
        },
        "model": "as-served",
        "ok": true,
        "providerId": "openai-compat",
        "value": "A walk",
      },
      "runs": [
        {
          "cacheHit": false,
          "dateIso": "2026-12-01",
          "finishReason": "stop",
          "latencyMs": 7,
          "model": "as-served",
          "payload": {
            "reasoning": "hm",
            "response": "{"title":"A walk"}",
            "system": "sys

    Respond with a single JSON object matching this schema (no prose, no code fence): {"type":"object","properties":{"title":{"type":"string"}},"required":["title"],"additionalProperties":false}",
            "truncated": false,
            "user": "hi",
          },
          "project": "garden",
          "providerId": "openai-compat",
          "reasoning": "off",
          "responsePreview": "{"title":"A walk"}",
          "status": "ok",
          "taskId": "outcome",
          "title": "Walks",
          "usage": {
            "completionTokens": 2,
            "promptTokens": 3,
          },
        },
      ],
    }
  `)
  expect(asked[0]).toMatchObject({ jobId: 'outcome', disableReasoning: true, responseSchema: contract.outputSchema, onlyThisComputer: false })
  expect([...kept.keys()]).toEqual(['outcome/key|v3|qwen3.8-27b|roff'])
})

it('the same question again is answered from what was kept, and asked anew on request', async () => {
  await outcome()
  clearTelemetryBlock()
  expect(await outcome()).toMatchInlineSnapshot(`
    {
      "result": {
        "cacheHit": true,
        "meta": {
          "from": "test",
          "reasoning": "off",
        },
        "model": "as-served",
        "ok": true,
        "providerId": "openai-compat",
        "value": "A walk",
      },
      "runs": [
        {
          "cacheHit": true,
          "dateIso": "2026-12-01",
          "latencyMs": 0,
          "model": "as-served",
          "project": "garden",
          "providerId": "openai-compat",
          "status": "cache-hit",
          "taskId": "outcome",
          "title": "Walks",
        },
      ],
    }
  `)
  expect(asked).toHaveLength(1)
  await outcome({ refresh: true })
  expect(asked).toHaveLength(2)
})

it('a kept answer that cannot be read is asked for again', async () => {
  await outcome()
  for (const record of kept.values()) record.valueJson = '{'
  expect((await outcome()).result).toMatchObject({ ok: true, value: 'A walk', cacheHit: false })
  expect(asked).toHaveLength(2)
})

it('a prompt longer than the model reads is not sent', async () => {
  const { result, runs } = await outcome({}, 'word '.repeat(400_000))
  expect(asked).toHaveLength(0)
  expect(result).toMatchObject({ ok: false, error: { kind: 'context-overflow', taskId: 'outcome' } })
  expect(runs).toHaveLength(1)
  expect(runs[0]).toMatchObject({ status: 'error', latencyMs: 0, project: 'garden', error: result.error, payload: { truncated: true } })
})

it('an answer that was cut off', async () => {
  answer = { finishReason: 'length', content: '{"title":"A wa' }
  expect(await outcome()).toMatchInlineSnapshot(`
    {
      "result": {
        "error": {
          "details": {
            "rawContent": "{"title":"A wa",
          },
          "kind": "truncated",
          "message": "Output truncated at the 4096-token stop-limit",
          "model": "qwen3.8-27b",
          "providerId": "openai-compat",
          "taskId": "outcome",
        },
        "ok": false,
      },
      "runs": [
        {
          "dateIso": "2026-12-01",
          "error": {
            "kind": "truncated",
            "message": "Model hit the output stop-limit",
            "model": "qwen3.8-27b",
            "providerId": "openai-compat",
            "taskId": "outcome",
          },
          "finishReason": "length",
          "latencyMs": 7,
          "model": "qwen3.8-27b",
          "payload": {
            "reasoning": "hm",
            "response": "{"title":"A wa",
            "system": "sys

    Respond with a single JSON object matching this schema (no prose, no code fence): {"type":"object","properties":{"title":{"type":"string"}},"required":["title"],"additionalProperties":false}",
            "truncated": false,
            "user": "hi",
          },
          "project": "garden",
          "providerId": "openai-compat",
          "reasoning": "off",
          "status": "error",
          "taskId": "outcome",
          "title": "Walks",
          "usage": {
            "completionTokens": 2,
            "promptTokens": 3,
          },
        },
      ],
    }
  `)
  expect(answersKept()).toEqual([])
})

it('an answer in the wrong shape', async () => {
  answer = { content: 'Sure: {"name":"A walk"}' }
  expect(await outcome()).toMatchInlineSnapshot(`
    {
      "result": {
        "error": {
          "details": {
            "rawContent": "Sure: {"name":"A walk"}",
          },
          "kind": "schema-violation",
          "message": "$.title: missing required field",
          "model": "qwen3.8-27b",
          "providerId": "openai-compat",
          "taskId": "outcome",
        },
        "ok": false,
      },
      "runs": [
        {
          "dateIso": "2026-12-01",
          "error": {
            "details": {
              "rawContent": "Sure: {"name":"A walk"}",
            },
            "kind": "schema-violation",
            "message": "$.title: missing required field",
            "model": "qwen3.8-27b",
            "providerId": "openai-compat",
            "taskId": "outcome",
          },
          "finishReason": "stop",
          "latencyMs": 7,
          "model": "qwen3.8-27b",
          "payload": {
            "reasoning": "hm",
            "response": "Sure: {"name":"A walk"}",
            "system": "sys

    Respond with a single JSON object matching this schema (no prose, no code fence): {"type":"object","properties":{"title":{"type":"string"}},"required":["title"],"additionalProperties":false}",
            "truncated": false,
            "user": "hi",
          },
          "project": "garden",
          "providerId": "openai-compat",
          "reasoning": "off",
          "status": "error",
          "taskId": "outcome",
          "title": "Walks",
          "usage": {
            "completionTokens": 2,
            "promptTokens": 3,
          },
        },
      ],
    }
  `)
  expect(answersKept()).toEqual([])
})

it('an answer the task has no use for', async () => {
  answer = { content: '```json\n{"title":"nothing"}\n```' }
  expect(await outcome()).toMatchInlineSnapshot(`
    {
      "result": {
        "error": {
          "kind": "empty-content",
          "message": "Contract discarded model output",
          "model": "qwen3.8-27b",
          "providerId": "openai-compat",
          "taskId": "outcome",
        },
        "ok": false,
      },
      "runs": [
        {
          "dateIso": "2026-12-01",
          "error": {
            "kind": "empty-content",
            "message": "Contract discarded model output",
            "model": "qwen3.8-27b",
            "providerId": "openai-compat",
            "taskId": "outcome",
          },
          "finishReason": "stop",
          "latencyMs": 7,
          "model": "qwen3.8-27b",
          "payload": {
            "reasoning": "hm",
            "response": "\`\`\`json
    {"title":"nothing"}
    \`\`\`",
            "system": "sys

    Respond with a single JSON object matching this schema (no prose, no code fence): {"type":"object","properties":{"title":{"type":"string"}},"required":["title"],"additionalProperties":false}",
            "truncated": false,
            "user": "hi",
          },
          "project": "garden",
          "providerId": "openai-compat",
          "reasoning": "off",
          "status": "error",
          "taskId": "outcome",
          "title": "Walks",
          "usage": {
            "completionTokens": 2,
            "promptTokens": 3,
          },
        },
      ],
    }
  `)
  expect(answersKept()).toEqual([])
})

it('a server that refuses', async () => {
  answer = Object.assign(new Error('busy'), { httpStatus: 503 })
  expect(await outcome()).toMatchInlineSnapshot(`
    {
      "result": {
        "error": {
          "httpStatus": 503,
          "kind": "http-error",
          "message": "busy",
          "model": "qwen3.8-27b",
          "providerId": "openai-compat",
          "taskId": "outcome",
        },
        "ok": false,
      },
      "runs": [
        {
          "dateIso": "2026-12-01",
          "error": {
            "httpStatus": 503,
            "kind": "http-error",
            "message": "busy",
            "model": "qwen3.8-27b",
            "providerId": "openai-compat",
            "taskId": "outcome",
          },
          "latencyMs": 0,
          "model": "qwen3.8-27b",
          "payload": {
            "system": "sys

    Respond with a single JSON object matching this schema (no prose, no code fence): {"type":"object","properties":{"title":{"type":"string"}},"required":["title"],"additionalProperties":false}",
            "truncated": false,
            "user": "hi",
          },
          "project": "garden",
          "providerId": "openai-compat",
          "reasoning": "off",
          "status": "error",
          "taskId": "outcome",
          "title": "Walks",
        },
      ],
    }
  `)
})

it('a run that was stopped is not listed', async () => {
  const stop = new AbortController()
  stop.abort(new DOMException('gone', 'AbortError'))
  const { result, runs } = await outcome({ signal: stop.signal })
  expect(result).toEqual({ ok: false, error: { kind: 'aborted', message: 'Cancelled', providerId: 'openai-compat', taskId: 'outcome', model: 'qwen3.8-27b' } })
  expect([asked.length, runs.length]).toEqual([0, 0])
})
