// AIKit: asking an AI, and the AI sessions on this Mac.
//
//   import { askTabAiOrch } from '@/kit/AIKit'
//
// Each piece is described in docs/personal-tabs/kit/aikit.md, in the order it stands here. The kits, and
// how a piece is added: ./index.ts. Only `export … from` lines here: the build counts on it (vite.config.ts).

// ── Asking ──
export { askTabAiOrch, readTabLocalAiOrch, type TabLocalAiBlock } from '@/services/orchestrators/tabServicesOrch'
export { askTabAiShapeOrch, TabAiProblemBlock, type AskTabAiShapeBlock, type TabAiShapeBlock } from '@/services/orchestrators/tabAiShapeOrch'
export { s as aiShapeBlock } from '@/services/lego_blocks/units/intelligence/schemaBlock'
export { findQuotationBlock } from '@/services/lego_blocks/units/quotationBlock'

// ── AI sessions ──
export { useOpenSessionsBlock, type UseOpenSessionsBlock } from '@/components/lego_blocks/hooks/useOpenSessionsBlock'
export { useLeftSessionTabsBlock, type UseLeftSessionTabsBlock } from '@/components/lego_blocks/hooks/useLeftSessionTabsBlock'
export { useNamedSessionsBlock } from '@/components/lego_blocks/hooks/useNamedSessionsBlock'
export { useSessionsUnderBlock } from '@/components/lego_blocks/hooks/useSessionsUnderBlock'
export type { SessionUnderBlock } from '@/services/orchestrators/sessionsUnderOrch'
export { SessionTimelineBlock, type TimelineSessionBlock } from '@/components/lego_blocks/integrations/SessionTimelineBlock'
export { default as SessionTranscriptBlock } from '@/components/lego_blocks/integrations/SessionTranscriptBlock'
export { useSessionSummaryBlock } from '@/components/lego_blocks/hooks/useSessionSummaryBlock'
export { SessionShownFilesBlock } from '@/components/lego_blocks/integrations/SessionShownFilesBlock'
export { sittingAtBlock } from '@/services/lego_blocks/units/namedSessionBlock'
export { mergedSpansMsBlock, type WorkedSpanBlock } from '@/services/lego_blocks/units/workedSpansBlock'
export { coordinatorNameBlock, topicSessionNameBlock, coordinateWordsBlock } from '@/services/lego_blocks/units/claudeSessionStartTypesBlock'
export type { ClaudeSessionLeftoversBlock, LeftTabChoiceBlock } from '@/services/lego_blocks/units/openClaudeSessionTypesBlock'
export type { ClosedSessionBlock, OpenSessionBlock, LeftSessionTabBlock } from '@/services/orchestrators/openSessionsOrch'
export type { NamedSessionInfoBlock } from '@/services/orchestrators/namedSessionsOrch'

// ── The plan's week ──
export { usePlanWeekBlock, type PlanWeekBlock } from '@/components/lego_blocks/hooks/usePlanWeekBlock'
export { useWeekShareUsedBlock } from '@/components/lego_blocks/hooks/useWeekShareUsedBlock'
export type { WeekShareUsedBlock } from '@/services/lego_blocks/units/weekShareUsedBlock'

// ── So Far ──
export { putTopicInSectionOrch, readSoFarSectionsOrch, type SoFarSectionsBlock } from '@/services/orchestrators/soFarSectionsOrch'
