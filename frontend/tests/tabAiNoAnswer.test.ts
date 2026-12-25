import { expect, it, vi } from 'vitest'

// Nothing is not an answer: a tab would show it, or save it, as one.
const runContract = vi.hoisted(() => vi.fn())
vi.mock('@/services/orchestrators/intelligenceOrch', () => ({ runContract }))
vi.mock('@/services/lego_blocks/integrations/aiKeysClientBlock', () => ({ startAiKeysBlock: async () => undefined }))
vi.mock('@/services/orchestrators/aiSettingsOrch', () => ({ resolveAiSelectionOrch: async () => ({ provider: 'claude', model: 'm' }) }))
vi.mock('@/services/orchestrators/chatOrch', () => ({ sendChatWithTelemetryOrch: async () => ({ response: { content: ' \n' } }) }))
import { askTabAiShapeOrch } from '@/services/orchestrators/tabAiShapeOrch'
import { askTabAiOrch } from '@/services/orchestrators/tabServicesOrch'
import { s } from '@/services/lego_blocks/units/intelligence/schemaBlock'

it('a tab that asks in words is told there was no answer', async () => {
  await expect(askTabAiOrch('Sum up my week')).rejects.toThrow('gave no answer')
})

it('and so is one that asks for plain text in a shape', async () => {
  runContract.mockImplementation(async (contract: { finalize: (value: string) => unknown }) => (
    contract.finalize(' ') === null ? { ok: false, error: { kind: 'empty-content', message: '' } } : { ok: true, value: ' ' }))
  await expect(askTabAiShapeOrch({ tab: 't', task: 'sum-up', version: 1, instructions: 'Sum up', shape: s.string() }, 'My week')).rejects.toThrow('gave no answer')
})
