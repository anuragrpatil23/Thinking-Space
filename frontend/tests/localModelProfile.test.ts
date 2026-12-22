import { describe, expect, it } from 'vitest'
import { resolveModelProfileBlock } from '@/services/lego_blocks/units/intelligence/modelProfileBlock'
import {
  localModelNoticesBlock,
  parseLocalModelFactsBlock,
  pickLocalModelBlock,
  resolveLocalModelProfileBlock,
} from '@/services/lego_blocks/units/intelligence/localModelProfileBlock'

// What the app believes about a local model: the server's word, then the table's, then the
// cautious default, and always which of the three it was.

const MLX = { reasoningToggleLocation: 'top-level' as const, supportsTools: true, supportsJsonSchema: true }
const QWEN4 = 'mlx-community/Qwen4-35B-A3B-4bit'

describe('the table', () => {
  it.each([QWEN4, 'mlx-community/Qwen4-35B-A3B-oQ4e-mtp'])('knows %s', (id) => {
    const profile = resolveModelProfileBlock(id)
    expect(profile).toMatchObject({ family: 'Qwen 4', basis: 'listed', hasReasoningMode: true, supportsTools: false, supportsJsonSchema: false })
    // Its own maximum is 1,048,576; nobody has run a prompt near that.
    expect(profile.contextWindow).toBe(131_072)
  })

  it('takes a later Qwen as one that thinks, and says it is a guess', () => {
    for (const id of ['Qwen5-40B-4bit', 'org/Qwen-6-Next', 'qwen5.5-27b', 'Qwen10-9B']) {
      expect(resolveModelProfileBlock(id)).toMatchObject({ basis: 'family', hasReasoningMode: true, supportsTools: false })
    }
  })

  it('does not read a size as a version', () => {
    for (const id of ['Qwen-72B-Chat', 'qwen-7b', 'Qwen-4B', 'qwen1.5-72b']) {
      expect(resolveModelProfileBlock(id).basis).toBe('unlisted')
    }
    expect(resolveModelProfileBlock('Qwen3-4B').family).toBe('Qwen 3')
  })
})

describe('server first, then the table, then the default', () => {
  it('uses the default for a model nobody describes, as one that may think', () => {
    const { profile, sources } = resolveLocalModelProfileBlock('brand-new-thing', MLX, {})
    expect(profile).toMatchObject({ contextWindow: 8000, hasReasoningMode: true, supportsJsonSchema: false })
    expect(sources).toEqual({ contextWindow: 'default', thinking: 'default', tools: 'default', jsonSchema: 'default' })
  })

  it('takes the limit the server tested over everything', () => {
    const { profile, sources } = resolveLocalModelProfileBlock(QWEN4, MLX, { contextWindow: 1_048_576, contextWindowTested: 200_000 })
    expect(profile.contextWindow).toBe(200_000)
    expect(sources.contextWindow).toBe('server-tested')
  })

  it('never plans to a maximum nobody tested', () => {
    expect(resolveLocalModelProfileBlock(QWEN4, MLX, { contextWindow: 1_048_576 })).toMatchObject({
      profile: { contextWindow: 131_072 }, sources: { contextWindow: 'table' },
    })
    expect(resolveLocalModelProfileBlock('brand-new-thing', MLX, { contextWindow: 1_048_576 })).toMatchObject({
      profile: { contextWindow: 131_072 }, sources: { contextWindow: 'server' },
    })
    expect(resolveLocalModelProfileBlock(QWEN4, MLX, { contextWindow: 40_000 }).profile.contextWindow).toBe(40_000)
  })

  it('believes the server about thinking, tools and structured answers', () => {
    const { profile, sources } = resolveLocalModelProfileBlock(QWEN4, MLX, { thinking: false, tools: true, jsonSchema: true })
    expect(profile).toMatchObject({ hasReasoningMode: false, reasoningHeadroomTokens: 0, supportsTools: true, supportsJsonSchema: true })
    expect(sources).toMatchObject({ thinking: 'server', tools: 'server', jsonSchema: 'server' })
  })

  it('needs the server program to do it too, when only the table speaks', () => {
    const without = { ...MLX, supportsTools: false, supportsJsonSchema: false }
    expect(resolveLocalModelProfileBlock('Qwen3.8-27B', MLX, {}).profile.supportsJsonSchema).toBe(true)
    expect(resolveLocalModelProfileBlock('Qwen3.8-27B', without, {}).profile).toMatchObject({ supportsTools: false, supportsJsonSchema: false })
  })

  it('keeps room for the question when the window is small', () => {
    const { profile } = resolveLocalModelProfileBlock('qwq-32b', MLX, {})
    expect(profile.maxOutputTokens + profile.reasoningHeadroomTokens).toBeLessThanOrEqual(profile.contextWindow / 2)
  })
})

describe('what the server says', () => {
  it('reads the fields, and takes a missing or odd one as not said', () => {
    expect(parseLocalModelFactsBlock({
      context_window: 1_048_576, context_window_tested: 60_000, supports_thinking: true, supports_tools: false, supports_json_schema: null,
    })).toEqual({ contextWindow: 1_048_576, contextWindowTested: 60_000, thinking: true, tools: false })
    expect(parseLocalModelFactsBlock({ context_window: -1, supports_tools: 'yes' })).toEqual({})
    expect(parseLocalModelFactsBlock({ max_model_len: 32_768 })).toEqual({ contextWindow: 32_768 })
    expect(parseLocalModelFactsBlock(null)).toEqual({})
  })
})

describe('which model a request goes to', () => {
  const pick = (wanted: string | null, supervisorModel: string | null, listed: string[]) => pickLocalModelBlock({ wanted, supervisorModel, listed })

  it('uses the loaded one when the saved one is not it', () => {
    expect(pick('Qwen3.8', QWEN4, [QWEN4])).toEqual({ loaded: QWEN4, model: QWEN4 })
    expect(pick('Qwen3.8', null, [QWEN4])).toEqual({ loaded: QWEN4, model: QWEN4 })
  })
  it('believes the supervisor over a list of everything on disk', () => {
    expect(pick(null, 'b', ['a', 'b'])).toEqual({ loaded: 'b', model: 'b' })
  })
  it('leaves the choice alone when a server lists many and says nothing of which is loaded', () => {
    expect(pick('llama3.2', null, ['llama3.2:latest', 'x'])).toEqual({ loaded: null, model: 'llama3.2' })
    expect(pick(null, null, ['big:cloud', 'here'])).toEqual({ loaded: null, model: 'here' })
    expect(pick(null, null, [])).toEqual({ loaded: null, model: null })
  })
  it('never moves words meant for this Mac to a model that runs elsewhere', () => {
    expect(pick('mine', null, ['big:120b-cloud']).model).toBe('mine')
    expect(pick('big:120b-cloud', null, ['mine']).model).toBe('big:120b-cloud')
  })
})

describe('the plain lines', () => {
  const calm = { saved: true, up: true, savedModel: QWEN4, loadedModel: QWEN4, model: QWEN4, basis: 'listed' as const, contextWindow: 131_072, contextSource: 'table' as const, isFallback: false }
  const lines = (local: Parameters<typeof localModelNoticesBlock>[0]) => localModelNoticesBlock(local).map(notice => notice.text)
  it('says nothing when nothing is off', () => {
    expect(lines(calm)).toEqual([])
    expect(lines({ ...calm, saved: false, up: false })).toEqual([])
  })
  it('says what is off', () => {
    expect(lines({ ...calm, up: false })).toEqual(['The server is not running.'])
    expect(lines({ ...calm, savedModel: 'org/Qwen3.8-27B-4bit' })[0]).toBe('The saved model, Qwen3.8-27B-4bit, isn’t the one loaded. Qwen4-35B-A3B-4bit answers instead.')
    expect(lines({ ...calm, model: 'new', savedModel: null, loadedModel: 'new', basis: 'unlisted', contextWindow: 8000, contextSource: 'default' })).toEqual(['Unknown model: assuming it reads 8,000 tokens.'])
    expect(lines({ ...calm, isFallback: true })).toEqual(['The usual engine kept failing, so the spare one is running.'])
  })
  it('does not call a model unknown once the server has described it', () => {
    expect(lines({ ...calm, basis: 'unlisted', contextSource: 'server-tested' })).toEqual([])
  })
})
