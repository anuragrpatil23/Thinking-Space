// What a tab's `engine.ts` may import from the kit: types only, so none of the app's page
// code ends up in the main process. How and when to write one: docs/personal-tabs/ENGINES.md.
export type {
  EngineBlock,
  EngineCallsBlock,
  EngineCodeFolderBlock,
  EngineDocumentPasswordsBlock,
  EnginePaceBlock,
  EnginePaceOptionsBlock,
  EngineRunOptionsBlock,
  EngineRunResultBlock,
  EngineSecureStoreBlock,
  EngineToolsBlock,
  EngineVaultFileBlock,
} from '../../electron/src/lego_blocks/engineTypesBlock'
