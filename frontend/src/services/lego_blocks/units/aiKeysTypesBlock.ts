import type {
  AiKeyIdBlock,
  AiKeyInputBlock,
  AiKeyRequestBlock,
  AiKeyResponseBlock,
  AiKeysStatusBlock,
  AiRequestRouteBlock,
} from '../../../../electron/src/lego_blocks/aiKeysCoreBlock'

export type { AiKeyIdBlock, AiKeyInputBlock, AiKeyRequestBlock, AiKeyResponseBlock, AiKeysStatusBlock, AiRequestRouteBlock }

/** What holds the keys on this device: main on the Mac, the Keychain behind this page on the iPhone and iPad. */
export interface AiKeysHolderBlock {
  status(): Promise<AiKeysStatusBlock>
  draft(id: AiKeyIdBlock, input: AiKeyInputBlock): Promise<AiKeysStatusBlock>
  keepDraft(id: AiKeyIdBlock): Promise<AiKeysStatusBlock>
  dropDraft(): Promise<void>
  save(id: AiKeyIdBlock, input: AiKeyInputBlock): Promise<AiKeysStatusBlock>
  clear(ids: AiKeyIdBlock[]): Promise<AiKeysStatusBlock>
  migrate(found: unknown): Promise<{ moved: AiKeyIdBlock[]; why: string | null; status: AiKeysStatusBlock }>
  importSignIns(code: string): Promise<AiKeysStatusBlock>
  canUse(route: AiRequestRouteBlock): Promise<boolean>
}

export interface ElectronAiKeysBlock extends AiKeysHolderBlock {
  machineSignIns(): Promise<{ claude: boolean; codex: boolean; azure: boolean }>
  copySignInCode(): Promise<void>
  request(callId: string, request: AiKeyRequestBlock): Promise<AiKeyResponseBlock>
  cancel(callId: string): Promise<void>
}
