// ServiceKit: the web, keys and sign-ins, mail, and data that fetches itself.
//
//   import { defineTabSyncOrch } from '@/kit/ServiceKit'
//
// Each piece is described in docs/personal-tabs/kit/servicekit.md, in the order it stands here. The kits, and
// how a piece is added: ./index.ts. Only `export … from` lines here: the build counts on it (vite.config.ts).

// ── Data the tab fetches by itself ──
export {
  defineTabSyncOrch,
  type TabSyncBlock,
  type TabSyncDefinitionBlock,
  type TabSyncEachBlock,
  type TabSyncJobBlock,
  type TabSyncFetchBlock,
  type TabSyncAnswerBlock,
} from '@/services/orchestrators/tabSyncOrch'
export { SyncSourceError, SyncNotCoveredError, SyncNeedsYouError, SyncAwayError, SyncNotCoveredBlock, SyncNeedsYouBlock, SyncAwayBlock } from '@/services/orchestrators/syncEngineOrch'
export { default as TabSyncLineBlock } from '@/components/lego_blocks/integrations/TabSyncLineBlock'
export { useTabSyncBlock } from '@/components/lego_blocks/hooks/useTabSyncBlock'
// The line and the sheet alone, for something that is not a sync
export { SyncLineBlock, type SyncToneBlock } from '@/components/lego_blocks/units/ui/SyncSheetPartsBlock'
export { SyncPanelBlock, type SyncMarkBlock, type SyncRecentGroupBlock, type SyncRowBlock } from '@/components/lego_blocks/units/ui/SyncPanelBlock'

// ── The web, once ──
export { fetchTabWebTextOrch, fetchTabWebJsonOrch, fetchTabWebBytesOrch, printTabWebPageOrch, type TabWebAnswerBlock, type TabWebBytesBlock } from '@/services/orchestrators/tabServicesOrch'
export { readTabSiteOrch, type TabSiteRequestBlock } from '@/services/orchestrators/tabSiteOrch'

// ── Keys and sign-ins ──
export { ConnectionRowBlock } from '@/components/lego_blocks/units/ConnectionRowBlock'
export { SecretFieldBlock } from '@/components/lego_blocks/units/ui/FieldsBlock'
export { useTabSecretBlock, type UseTabSecretBlock } from '@/components/lego_blocks/hooks/useTabSecretBlock'
export { requestWithTabSecretOrch, readTabSecretStatusOrch } from '@/services/orchestrators/tabServicesOrch'
export { readTabMailStatusOrch } from '@/services/orchestrators/tabMailOrch'

// ── Mail ──
export { useTabMailLoginBlock, type UseTabMailLoginBlock } from '@/components/lego_blocks/hooks/useTabMailLoginBlock'
export { TabMailAccountRowBlock } from '@/components/lego_blocks/integrations/TabMailAccountRowBlock'
export { TabMailLabelFieldBlock } from '@/components/lego_blocks/integrations/TabMailLabelFieldBlock'
export { fetchTabMailOrch, listTabMailLabelsOrch, markTabMailOrch, type TabMailQueryBlock, type TabMailMessageBlock, type TabMailFetchBlock } from '@/services/orchestrators/tabMailOrch'

// ── When something fails ──
export { tellFailureBlock } from '@/services/lego_blocks/units/debugLogBlock'

// ── The tab's own engine ──
// The tab's own main-process code, for the few things the kit cannot do (docs/personal-tabs/ENGINES.md)
export { useTabEngineBlock, type UseTabEngineBlock } from '@/components/lego_blocks/hooks/useTabEngineBlock'
