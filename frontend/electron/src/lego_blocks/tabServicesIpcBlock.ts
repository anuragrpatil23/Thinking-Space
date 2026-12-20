// The desktop services a personal tab reaches through the kit, as IPC handlers:
// secrets bound to one host, and reading documents with saved passwords.
// Contract: docs/contracts/SECURITY.md (a tab is code the app did not ship).
import { ipcMain } from 'electron';
import * as fsPromises from 'fs/promises';
import * as path from 'path';
import { createDocumentReaderBlock, type DocumentReaderKindBlock } from './documentReaderWindowBlock';
import {
  canKeepDocumentPasswordsBlock,
  cleanDocumentPasswordLabelBlock,
  documentPasswordLabelsBlock,
  documentPasswordsForReaderBlock,
  documentPasswordsOfEveryTabBlock,
  isTabIdBlock,
  removeDocumentPasswordBlock,
  saveDocumentPasswordBlock,
  type DocumentPasswordBlock,
} from './tabDocumentPasswordStoreBlock';
import { clearTabSecretBlock, readTabSecretStatusBlock, requestWithTabSecretBlock, saveTabSecretBlock, type TabSecretRequestBlock } from './tabSecretStoreBlock';
import { resolveInsideVaultBlock } from './vaultPathGuardBlock';
import { registerTabFileTrashIpcBlock } from './tabFileTrashBlock';
import { registerTabMailIpcBlock } from './tabMailBlock';

const MAX_DOCUMENT_BYTES = 200 * 1024 * 1024;
const KINDS: DocumentReaderKindBlock[] = ['pdf', 'sheet', 'zip'];

interface ReadInput {
  tab?: unknown;
  kind?: unknown;
  vaultRoot?: unknown;
  path?: unknown;
  bytes?: unknown;
  passwords?: unknown;
}

/** The kind of reader a file's name calls for, or null. */
export function documentKindForPathBlock(relPath: string): DocumentReaderKindBlock | null {
  const ext = path.extname(relPath).toLowerCase();
  if (ext === '.pdf') return 'pdf';
  if (['.xlsx', '.xlsm', '.xls', '.csv'].includes(ext)) return 'sheet';
  if (ext === '.zip') return 'zip';
  return null;
}

async function readVaultFile(vaultRoot: unknown, relPath: unknown): Promise<Uint8Array> {
  if (typeof vaultRoot !== 'string' || typeof relPath !== 'string') throw new Error('[unreadable] A document needs its vault and its path.');
  const full = resolveInsideVaultBlock(vaultRoot, relPath);
  const stat = await fsPromises.stat(full).catch(() => null);
  if (!stat?.isFile()) throw new Error(`[unreadable] There is no file at "${relPath}".`);
  if (stat.size > MAX_DOCUMENT_BYTES) throw new Error('[too-large] This file is over 200 MB.');
  return new Uint8Array(await fsPromises.readFile(full));
}

function asBytes(value: unknown): Uint8Array {
  if (!(value instanceof Uint8Array)) throw new Error('[unreadable] A document needs a path or its bytes.');
  if (value.byteLength > MAX_DOCUMENT_BYTES) throw new Error('[too-large] This file is over 200 MB.');
  return value;
}

/** Zip members come back from the page as base64; the renderer gets bytes. */
function withBytes(kind: DocumentReaderKindBlock, result: unknown): unknown {
  if (kind === 'pdf-unlock' && result && typeof result === 'object') {
    const unlocked = result as { openedWith: unknown; base64: string };
    return { openedWith: unlocked.openedWith, bytes: new Uint8Array(Buffer.from(unlocked.base64, 'base64')) };
  }
  if (kind !== 'zip' || !result || typeof result !== 'object') return result;
  const zip = result as { openedWith: unknown; members: { name: string; base64: string }[] };
  return { openedWith: zip.openedWith, members: zip.members.map((member) => ({ name: member.name, bytes: new Uint8Array(Buffer.from(member.base64, 'base64')) })) };
}

export function registerTabServicesIpcBlock(options: { scheme: string; appDir: string; assertPublicFetchUrl: Parameters<typeof requestWithTabSecretBlock>[1] }): void {
  // Secrets a personal tab saves: each is bound to one host, main alone uses it,
  // and the renderer never reads a value back.
  ipcMain.handle('tabSecrets:status', async (_event, tab: unknown, name: unknown) => readTabSecretStatusBlock(tab, name));
  ipcMain.handle('tabSecrets:save', async (_event, tab: unknown, name: unknown, value: unknown, host: unknown) => saveTabSecretBlock(tab, name, value, host));
  ipcMain.handle('tabSecrets:clear', async (_event, tab: unknown, name: unknown) => clearTabSecretBlock(tab, name));
  ipcMain.handle('tabSecrets:request', async (_event, input: TabSecretRequestBlock) => {
    if (!input || typeof input !== 'object') throw new Error('tabSecrets:request needs a request.');
    return requestWithTabSecretBlock(input, options.assertPublicFetchUrl);
  });

  // Documents: read in the sandboxed reader window, with the tab's saved passwords.
  // A password's value never crosses back to the renderer.
  // Marked files to the Trash, after main's own dialog (tabFileTrashBlock.ts).
  registerTabFileTrashIpcBlock();
  registerTabMailIpcBlock();

  const reader = createDocumentReaderBlock(options.scheme, options.appDir);
  const read = async (kind: DocumentReaderKindBlock, bytes: Uint8Array, passwords: DocumentPasswordBlock[]) => withBytes(kind, await reader.read(kind, bytes, passwords));

  ipcMain.handle('tabDocuments:read', async (_event, input: ReadInput) => {
    if (!input || typeof input !== 'object' || !isTabIdBlock(input.tab)) throw new Error('[unreadable] tabDocuments:read needs a tab.');
    const kind = input.kind as DocumentReaderKindBlock;
    if (!KINDS.includes(kind)) throw new Error('[unreadable] Unknown kind of document.');
    const bytes = input.path !== undefined ? await readVaultFile(input.vaultRoot, input.path) : asBytes(input.bytes);
    const passwords = input.passwords === 'saved' ? await documentPasswordsForReaderBlock(input.tab) : [];
    return read(kind, bytes, passwords);
  });

  // A protected PDF for the app's own reader (Explorer, a tab's pane): the reader window hands back
  // an unlocked copy and the label that worked, never the password. Explorer belongs to no tab, so
  // without one every tab's saved passwords are tried.
  ipcMain.handle('documents:unlockPdf', async (_event, input: { vaultRoot?: unknown; path?: unknown; tab?: unknown }) => {
    if (!input || typeof input !== 'object' || typeof input.path !== 'string' || !/\.pdf$/i.test(input.path)) throw new Error('[not-pdf] Only a PDF in the vault can be unlocked.');
    const bytes = await readVaultFile(input.vaultRoot, input.path);
    const passwords = input.tab !== undefined && input.tab !== null ? await documentPasswordsForReaderBlock(input.tab) : await documentPasswordsOfEveryTabBlock();
    return read('pdf-unlock', bytes, passwords);
  });

  ipcMain.handle('tabDocuments:passwords', async (_event, tab: unknown) => ({
    available: canKeepDocumentPasswordsBlock(),
    labels: canKeepDocumentPasswordsBlock() ? await documentPasswordLabelsBlock(tab) : [],
  }));

  ipcMain.handle('tabDocuments:passwordAdd', async (_event, tab: unknown, label: unknown, value: unknown, verify: unknown) => {
    if (verify !== undefined && verify !== null) {
      const { vaultRoot, path: relPath } = verify as { vaultRoot?: unknown; path?: unknown };
      if (typeof relPath !== 'string') throw new Error('The file to check the password with needs a path.');
      const kind = documentKindForPathBlock(relPath);
      if (!kind) throw new Error('A password can be checked against a PDF, a spreadsheet or a zip only.');
      const bytes = await readVaultFile(vaultRoot, relPath);
      const opensWithout = await read(kind, bytes, []).then(() => true, () => false);
      if (opensWithout) throw new Error(`"${relPath}" opens without a password, so it cannot check this one. Pick a protected file.`);
      const cleanLabel = cleanDocumentPasswordLabelBlock(label);
      // A typed password is not believed until it opens the file.
      await read(kind, bytes, [{ label: cleanLabel, value: typeof value === 'string' ? value : '' }]).catch(() => {
        throw new Error(`That password does not open "${relPath}". Nothing was saved.`);
      });
    }
    await saveDocumentPasswordBlock(tab, label, value);
  });

  ipcMain.handle('tabDocuments:passwordRemove', async (_event, tab: unknown, label: unknown) => removeDocumentPasswordBlock(tab, label));

  // The one-off move from the spreadsheets passwords are kept in today. The
  // sheet is read here, in main's care, so its values never reach the page.
  ipcMain.handle('tabDocuments:passwordImport', async (_event, tab: unknown, vaultRoot: unknown, relPath: unknown, columns: unknown) => {
    if (!isTabIdBlock(tab)) throw new Error('That tab id is not valid.');
    const { label: labelColumn, value: valueColumn } = (columns ?? {}) as { label?: unknown; value?: unknown };
    if (typeof labelColumn !== 'string' || typeof valueColumn !== 'string' || !labelColumn.trim() || !valueColumn.trim()) throw new Error('Name the label column and the password column.');
    if (typeof relPath !== 'string' || documentKindForPathBlock(relPath) !== 'sheet') throw new Error('Passwords can be brought in from a spreadsheet or CSV file only.');
    const bytes = await readVaultFile(vaultRoot, relPath);
    const sheet = await read('sheet', bytes, await documentPasswordsForReaderBlock(tab)) as { sheets: { rows: unknown[][] }[] };
    const wanted = [labelColumn, valueColumn].map((name) => name.trim().toLowerCase());
    let added = 0;
    let skipped = 0;
    let found = false;
    for (const { rows } of sheet.sheets) {
      const headerAt = rows.findIndex((row) => wanted.every((name) => row.some((cell) => typeof cell === 'string' && cell.trim().toLowerCase() === name)));
      if (headerAt < 0) continue;
      found = true;
      const header = rows[headerAt].map((cell) => (typeof cell === 'string' ? cell.trim().toLowerCase() : ''));
      const labelAt = header.indexOf(wanted[0]);
      const valueAt = header.indexOf(wanted[1]);
      for (const row of rows.slice(headerAt + 1)) {
        const label = row[labelAt];
        const value = row[valueAt];
        if ((typeof label !== 'string' && typeof label !== 'number') || (typeof value !== 'string' && typeof value !== 'number') || String(label).trim() === '' || String(value) === '') {
          if (label !== null || value !== null) skipped += 1;
          continue;
        }
        try {
          if (await saveDocumentPasswordBlock(tab, String(label), String(value), { onlyIfNew: true })) added += 1;
          else skipped += 1;
        } catch {
          skipped += 1;
        }
      }
    }
    if (!found) throw new Error(`No sheet in "${relPath}" has the columns "${labelColumn}" and "${valueColumn}".`);
    return { added, skipped };
  });
}
