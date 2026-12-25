import { expect, it, vi } from 'vitest'

const send = vi.hoisted(() => vi.fn())
vi.mock('@/services/orchestrators/chatOrch', () => ({ sendChatWithTelemetryOrch: send }))
vi.mock('@/services/orchestrators/aiSettingsOrch', () => ({ resolveAiSelectionOrch: async () => ({ provider: 'claude', model: 'm' }) }))
import { runAiAssistOrch } from '@/services/orchestrators/aiAssistOrch'

it('no answer is not a suggestion to empty the note', async () => {
  send.mockResolvedValueOnce({ response: { content: ' \n', provider: 'claude', model: 'm' } })
  await expect(runAiAssistOrch({ action: 'grammar', content: '---\ntitle: a\n---\nMy note' })).rejects.toThrow('gave no answer')
})
