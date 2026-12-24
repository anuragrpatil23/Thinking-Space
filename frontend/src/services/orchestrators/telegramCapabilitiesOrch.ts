// The `telegram.*` capabilities.

import { assertNonEmptyString, type CapabilityAreaBlock } from '@/services/lego_blocks/units/capabilityAreaBlock'
import { readTelegramCredsBlock, sendTelegramMessageBlock } from '@/services/lego_blocks/integrations/telegramBotBlock'
import { closeConversationBlock, openConversationBlock } from '@/services/lego_blocks/integrations/telegramConversationBlock'

export interface TelegramCapabilityInputs {
  'telegram.send_message': {
    text: string
    parseMode?: 'Markdown' | 'MarkdownV2' | 'HTML'
    chatId?: number | string
  }
  'telegram.open_conversation': {
    scheduleKey: string
    sessionId: string
    convId?: string
    chatId?: number | string
    cwd?: string
    ttlAt?: string
  }
  'telegram.close_conversation': {
    convId: string
    reason?: 'wrap_up' | 'ttl' | 'error' | 'manual'
    deleteClaudeSession?: boolean
  }
}

export interface TelegramCapabilityOutputs {
  'telegram.send_message': {
    messageId: number
    chatId: number | string
    sentAt: string
  }
  'telegram.open_conversation': {
    convId: string
    convPath: string
    activePath: string
    replacedConvId: string | null
  }
  'telegram.close_conversation': {
    convId: string
    status: 'closed'
    claudeSessionDeleted: boolean
    claudeSessionPaths: string[]
    activeCleared: boolean
  }
}

export const TELEGRAM_CAPABILITIES: CapabilityAreaBlock<TelegramCapabilityInputs, TelegramCapabilityOutputs> = {
  'telegram.send_message': {
    description: 'Send a Telegram message to the configured chat via the Kai bot.',
    readOnly: false,
    flags: [
      { flag: 'text', required: true, note: 'or use --text-file / --text-stdin for long messages' },
      { flag: 'parseMode', required: false, note: 'Markdown | MarkdownV2 | HTML' },
      { flag: 'chatId', required: false, note: 'defaults to chat_id from ~/.thinking-space/secrets.json' },
    ],
    examples: [
      'thinkspc telegram.send_message --text "Build is done"',
      'thinkspc telegram.send_message --text-file ./message.md --parseMode Markdown',
    ],
    run: async input => {
      assertNonEmptyString(input.text, 'text')
      const sent = await sendTelegramMessageBlock({
        text: input.text,
        parseMode: input.parseMode,
        chatId: input.chatId,
      })
      return {
        messageId: sent.messageId,
        chatId: sent.chatId,
        sentAt: new Date(sent.date * 1000).toISOString(),
      }
    },
  },
  'telegram.open_conversation': {
    description: 'Open a Telegram⇄Claude conversation: pin a sessionId to the active chat for poller-driven turn-taking.',
    readOnly: false,
    flags: [
      { flag: 'scheduleKey', required: true, note: 'scheduler key this conv belongs to' },
      { flag: 'sessionId', required: true, note: 'Claude Code sessionId to resume on replies' },
      { flag: 'convId', required: false, note: 'auto-generated if omitted' },
      { flag: 'chatId', required: false, note: 'defaults to chat_id from secrets.json' },
      { flag: 'cwd', required: false, note: 'defaults to process.cwd() at open time' },
      { flag: 'ttlAt', required: false, note: 'ISO; defaults to 23:59 local today' },
    ],
    examples: [
      'thinkspc telegram.open_conversation --scheduleKey daily-insight --sessionId "abc-123"',
      'thinkspc telegram.open_conversation --scheduleKey daily-insight --sessionId "abc-123" --ttlAt "2026-05-29T23:59:00Z"',
    ],
    run: async input => {
      assertNonEmptyString(input.scheduleKey, 'scheduleKey')
      assertNonEmptyString(input.sessionId, 'sessionId')
      const chatId = input.chatId ?? readTelegramCredsBlock().chatId
      const result = openConversationBlock({
        convId: input.convId,
        chatId,
        scheduleKey: input.scheduleKey,
        sessionId: input.sessionId,
        cwd: input.cwd,
        ttlAt: input.ttlAt,
      })
      return result
    },
  },
  'telegram.close_conversation': {
    description: 'Close a Telegram conversation, clear the active pointer, and delete the Claude Code session JSONL.',
    readOnly: false,
    flags: [
      { flag: 'convId', required: true },
      { flag: 'reason', required: false, note: 'wrap_up | ttl | error | manual' },
      { flag: 'deleteClaudeSession', required: false, note: 'default true; deletes ~/.claude/projects/*/<sessionId>.jsonl' },
    ],
    examples: [
      'thinkspc telegram.close_conversation --convId "conv-20260529-..." --reason wrap_up',
      'thinkspc telegram.close_conversation --convId "conv-20260529-..." --reason ttl --deleteClaudeSession false',
    ],
    run: async input => {
      assertNonEmptyString(input.convId, 'convId')
      const result = closeConversationBlock({
        convId: input.convId,
        reason: input.reason,
        deleteClaudeSession: input.deleteClaudeSession,
      })
      return result
    },
  },
}
