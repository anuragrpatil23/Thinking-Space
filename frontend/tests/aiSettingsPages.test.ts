// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { aiChoiceNameBlock, shortAiModelNameBlock } from '../src/services/lego_blocks/units/aiModelNameBlock'
import { readAiSettingsBlock, resolveAiThinkingForProviderBlock, resolveContractThinkingBlock, setSelectedAiThinkingBlock } from '../src/services/lego_blocks/integrations/aiSettingsBlock'
import { groupPathLabelBlock, orderGroupsBlock } from '../src/services/lego_blocks/units/groupTreeBlock'

describe('AI names in Settings', () => {
  it('reads as a person would say it, and leaves an unknown id alone', () => {
    expect(shortAiModelNameBlock('claude-sonnet-4-5-20250929')).toBe('Sonnet 4.5')
    expect(shortAiModelNameBlock('claude-opus-5-6')).toBe('Opus 5.6')
    expect(shortAiModelNameBlock('mlx-community/Qwen3-27B-4bit')).toBe('Qwen3-27B-4bit')
    expect(shortAiModelNameBlock('gpt-5.3-codex')).toBe('gpt-5.3-codex')
    expect(aiChoiceNameBlock('opensource-ai', 'local-model')).toBe('Local model')
    expect(aiChoiceNameBlock('openai-codex', 'gpt-5')).toBe('OpenAI · gpt-5')
  })
})

describe('Local model thinks first', () => {
  beforeEach(() => localStorage.clear())
  const both = () => [resolveAiThinkingForProviderBlock('opensource-ai'), resolveContractThinkingBlock('ai_activity', 'opensource-ai')]
  it('"When you ask" thinks when asked and not on its own; the other two are the same for both', () => {
    setSelectedAiThinkingBlock('opensource-ai', true)
    expect(both()).toEqual([true, true])
    setSelectedAiThinkingBlock('opensource-ai', false)
    expect(both()).toEqual([false, false])
    setSelectedAiThinkingBlock('opensource-ai', null)
    expect(both()).toEqual([true, false])
    expect(readAiSettingsBlock().selectedThinkingByProvider).toEqual({})
  })
})

describe('groups inside groups', () => {
  const groups = [
    { id: 'b', name: 'Science', parentGroupId: 'a' },
    { id: 'a', name: 'Reading', parentGroupId: null },
    { id: 'c', name: 'Lost', parentGroupId: 'gone' },
  ]
  it('lists each group after its parent, and loses none', () => {
    const order = orderGroupsBlock(groups).map(g => g.id)
    expect([...order].sort()).toEqual(['a', 'b', 'c'])
    expect(order.indexOf('a')).toBeLessThan(order.indexOf('b'))
  })
  it('names a group by its path', () => {
    expect(groupPathLabelBlock(groups, 'b')).toBe('Reading / Science')
  })
})
