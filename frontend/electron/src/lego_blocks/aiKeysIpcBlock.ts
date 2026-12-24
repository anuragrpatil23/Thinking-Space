// ⚠ SECURITY-CRITICAL — the AI keys as the renderer reaches them. It can save,
// clear, try and ask about a key, and ask main for one of six fixed requests; no
// handler returns a key, a token or a header, or takes an address to send one to.
// Rules: aiKeysCoreBlock.ts and docs/contracts/SECURITY.md.

import { clipboard, ipcMain, net, type IpcMainInvokeEvent, type WebContents } from 'electron';
import { aiSignInCodeBlock, createAiKeysBlock, type AiKeyRequestBlock, type AiKeysBlock, type AiKeysStatusBlock } from './aiKeysCoreBlock';
import { aiKeysStoreForBlock } from './aiKeysStoreBlock';
import { machineAzureSignInBlock, machineClaudeSignInBlock, machineCodexSignInBlock } from './aiMachineSignInBlock';
import { readAzureTokenBlock, readClaudeCredentialsBlock, readCodexCredentialsBlock } from './aiCredentialBlock';
import { writePersistedOpensourceAiBaseUrlBlock } from './opensourceAiBaseUrlPersistenceBlock';

/** `profileOf` is main's own record of which profile a window belongs to; the renderer never names one. */
export function registerAiKeysIpcBlock(profileOf: (sender: WebContents) => string): void {
  const byProfile = new Map<string, AiKeysBlock>();
  const keysFor = (event: IpcMainInvokeEvent): AiKeysBlock => {
    const profileId = profileOf(event.sender);
    const known = byProfile.get(profileId);
    if (known) return known;
    const keys = createAiKeysBlock({
      store: aiKeysStoreForBlock(profileId),
      fetch: (url, init) => net.fetch(url, init) as unknown as Promise<Response>,
      fromPage: false,
      machine: { claude: machineClaudeSignInBlock, codex: machineCodexSignInBlock, azure: machineAzureSignInBlock },
    });
    byProfile.set(profileId, keys);
    return keys;
  };
  /** By the caller's own id, which a page makes up at random. */
  const running = new Map<string, AbortController>();

  // The local server's address joins the CSP at the next start (contentPolicyBlock.ts).
  const noteLocalAddress = (status: AiKeysStatusBlock): AiKeysStatusBlock => {
    try {
      if (status.local.baseUrl) writePersistedOpensourceAiBaseUrlBlock(status.local.baseUrl);
    } catch {
      // The address is only needed at the next start; the key itself is saved.
    }
    return status;
  };

  ipcMain.handle('aiKeys:status', (event) => keysFor(event).status());
  ipcMain.handle('aiKeys:draft', (event, id: unknown, input: unknown) => keysFor(event).draft(id, input));
  ipcMain.handle('aiKeys:keepDraft', async (event, id: unknown) => noteLocalAddress(await keysFor(event).keepDraft(id)));
  ipcMain.handle('aiKeys:dropDraft', (event) => keysFor(event).dropDraft());
  ipcMain.handle('aiKeys:save', async (event, id: unknown, input: unknown) => noteLocalAddress(await keysFor(event).save(id, input)));
  ipcMain.handle('aiKeys:clear', (event, ids: unknown) => keysFor(event).clear(ids));
  ipcMain.handle('aiKeys:migrate', async (event, found: unknown) => {
    const result = await keysFor(event).migrate(found);
    noteLocalAddress(result.status);
    return result;
  });
  ipcMain.handle('aiKeys:importSignIns', (event, code: unknown) => keysFor(event).importSignIns(code));
  ipcMain.handle('aiKeys:canUse', (event, route: unknown) => keysFor(event).canUse(route));

  // Who is signed in on this Mac outside the app: yes or no, with no refresh.
  ipcMain.handle('aiKeys:machineSignIns', async () => {
    const [claude, codex, azure] = await Promise.all(
      [readClaudeCredentialsBlock, readCodexCredentialsBlock, readAzureTokenBlock].map(read => read().then(Boolean, () => false)),
    );
    return { claude, codex, azure };
  });

  // The code goes from main to the clipboard; the renderer only hears that it worked.
  ipcMain.handle('aiKeys:copySignInCode', async () => {
    const [claude, codex] = await Promise.all([machineClaudeSignInBlock(), machineCodexSignInBlock()]);
    clipboard.writeText(aiSignInCodeBlock(claude, codex));
  });

  ipcMain.handle('aiKeys:request', async (event, callId: unknown, input: AiKeyRequestBlock) => {
    if (typeof callId !== 'string' || !callId || running.has(callId)) throw new Error('A request needs its own id.');
    const controller = new AbortController();
    running.set(callId, controller);
    try {
      return await keysFor(event).request(input, controller.signal);
    } finally {
      running.delete(callId);
    }
  });
  ipcMain.handle('aiKeys:cancel', (_event, callId: unknown) => {
    if (typeof callId === 'string') running.get(callId)?.abort();
  });
}
