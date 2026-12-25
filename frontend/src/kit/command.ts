// What a tab's `command.ts` may import from the kit: types, and plain pieces that need no page,
// so none of the app's page code ends up in the command line. How and when to write one:
// docs/personal-tabs/COMMANDS.md.
export type {
  TabCommandBlock,
  TabCommandFieldBlock,
  TabCommandHostBlock,
  TabCommandPartBlock,
  TabCommandResultBlock,
} from '@/services/lego_blocks/units/tabCommandBlock'
export type { FileSettingBlock } from '@/services/lego_blocks/integrations/settingFileBlock'
export { wordListKindBlock, type SettingKindBlock } from '../../electron/src/lego_blocks/settingValueBlock'
export { matchProjectRootBlock } from '@/services/lego_blocks/units/projectRegistryBlock'
export { readRoundsBlock, startsTurnBlock, topicNumbersInBlock } from '@/services/lego_blocks/units/sessionRoundsBlock'
export { sessionsUnderBlock, type StartedSessionBlock } from '@/services/lego_blocks/units/sessionsUnderBlock'
export { createClaudeSessionTranscriptsBlock } from '../../electron/src/lego_blocks/claudeSessionTranscriptsBlock'
export { weekShareUsedBlock } from '@/services/lego_blocks/units/weekShareUsedBlock'
