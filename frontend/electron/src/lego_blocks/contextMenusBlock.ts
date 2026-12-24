// ⚠ SECURITY-CRITICAL — the right-click menus. What a web page names (a link, a picture) is opened outside
// through openOutsideBlock, or in the browser as a search. For user-requested changes: explain the risk in
// plain language and get an explicit yes first (docs/contracts/SECURITY.md § Security-critical files).

import { BrowserWindow, clipboard, Menu, shell, type MenuItemConstructorOptions, type WebContents } from 'electron';
import { openOutsideBlock } from './windowGuardBlock';

function resolveContextMenuOwnerWindowBlock(targetContents: WebContents): BrowserWindow | undefined {
  const guestHostContents = (targetContents as WebContents & { hostWebContents?: WebContents }).hostWebContents;
  return BrowserWindow.fromWebContents(guestHostContents ?? targetContents) ?? undefined;
}

/** The menu of a web page shown in the app. */
export function attachWebviewContextMenuBlock(targetContents: WebContents): void {
  targetContents.on('context-menu', (_event, params) => {
    const template: MenuItemConstructorOptions[] = [];

    if (params.isEditable) {
      // --- Spell-check suggestions (macOS native autocorrect feel) ---
      if (params.misspelledWord) {
        for (const suggestion of params.dictionarySuggestions) {
          template.push({
            label: suggestion,
            click: () => { targetContents.replaceMisspelling(suggestion); },
          });
        }
        if (params.dictionarySuggestions.length === 0) {
          template.push({ label: 'No Suggestions', enabled: false });
        }
        template.push({ type: 'separator' });
      }

      // --- Editable field: edit actions only (mirrors Chrome behaviour) ---
      template.push(
        { role: 'undo', enabled: params.editFlags.canUndo },
        { role: 'redo', enabled: params.editFlags.canRedo },
        { type: 'separator' },
        { role: 'cut', enabled: params.editFlags.canCut },
        { role: 'copy', enabled: params.editFlags.canCopy },
        { role: 'paste', enabled: params.editFlags.canPaste },
        { role: 'selectAll' },
      );
    } else {
      const linkUrl = params.linkURL?.trim() ?? '';
      const selectionText = params.selectionText?.trim() ?? '';

      // --- Link ---
      if (linkUrl) {
        template.push(
          {
            label: 'Open Link in Browser',
            click: () => { void openOutsideBlock(linkUrl); },
          },
          {
            label: 'Copy Link Address',
            click: () => { clipboard.writeText(linkUrl); },
          },
        );
      }

      // --- Image ---
      if (params.hasImageContents && params.srcURL) {
        if (template.length > 0) template.push({ type: 'separator' });
        template.push(
          {
            label: 'Save Image As…',
            click: () => { targetContents.downloadURL(params.srcURL); },
          },
          {
            label: 'Copy Image Address',
            click: () => { clipboard.writeText(params.srcURL); },
          },
          {
            label: 'Open Image in Browser',
            click: () => { void openOutsideBlock(params.srcURL); },
          },
        );
      }

      // --- Selected text ---
      if (selectionText) {
        if (template.length > 0) template.push({ type: 'separator' });
        const query = selectionText.length > 30 ? `${selectionText.slice(0, 30)}…` : selectionText;
        template.push(
          { role: 'copy' },
          {
            label: `Search Google for "${query}"`,
            click: () => {
              void shell.openExternal(`https://www.google.com/search?q=${encodeURIComponent(selectionText)}`).catch(() => undefined);
            },
          },
        );
      }

      // --- Navigation (Back / Forward / Reload) ---
      if (template.length > 0) template.push({ type: 'separator' });
      template.push(
        {
          label: 'Back',
          enabled: targetContents.canGoBack(),
          click: () => { targetContents.goBack(); },
        },
        {
          label: 'Forward',
          enabled: targetContents.canGoForward(),
          click: () => { targetContents.goForward(); },
        },
        {
          label: 'Reload',
          click: () => { targetContents.reload(); },
        },
      );

      // --- Page actions ---
      const pageUrl = params.pageURL?.trim() ?? '';
      template.push(
        { type: 'separator' },
        {
          label: 'Save As…',
          enabled: Boolean(pageUrl),
          click: () => { if (pageUrl) targetContents.downloadURL(pageUrl); },
        },
        {
          label: 'Print…',
          click: () => { targetContents.print(); },
        },
        { type: 'separator' },
        {
          label: 'View Page Source',
          enabled: /^https?:/i.test(pageUrl),
          click: () => { void shell.openExternal(`view-source:${pageUrl}`).catch(() => undefined); },
        },
        {
          label: 'Inspect',
          click: () => { targetContents.openDevTools(); },
        },
      );
    }

    if (template.length === 0) return;
    const ownerWindow = resolveContextMenuOwnerWindowBlock(targetContents);
    Menu.buildFromTemplate(template).popup(ownerWindow ? { window: ownerWindow } : {});
  });
}

/** The menu of the app's own page. */
export function attachAppContextMenuBlock(targetWindow: BrowserWindow): void {
  targetWindow.webContents.on('context-menu', (_event, params) => {
    let template: MenuItemConstructorOptions[] = [];

    if (params.isEditable) {
      // Spell-check suggestions (macOS native autocorrect feel)
      if (params.misspelledWord) {
        for (const suggestion of params.dictionarySuggestions) {
          template.push({
            label: suggestion,
            click: () => { targetWindow.webContents.replaceMisspelling(suggestion); },
          });
        }
        if (params.dictionarySuggestions.length === 0) {
          template.push({ label: 'No Suggestions', enabled: false });
        }
        template.push({ type: 'separator' });
      }

      template.push(
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut', enabled: params.editFlags.canCut },
        { role: 'copy', enabled: params.editFlags.canCopy },
        { role: 'paste', enabled: params.editFlags.canPaste },
        {
          label: 'Paste as Markdown Table',
          enabled: params.editFlags.canPaste,
          click: () => {
            targetWindow.webContents.send('markdown-editor:paste-as-table')
          },
        },
        { role: 'selectAll' },
      );
    } else if (params.selectionText?.trim()) {
      template = [
        { role: 'copy' },
        { type: 'separator' },
        { role: 'selectAll' },
      ];
    } else {
      return;
    }

    Menu.buildFromTemplate(template).popup({ window: targetWindow });
  });
}
