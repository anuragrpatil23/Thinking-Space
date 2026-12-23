// The menu bar and the Dock icon's menu.

import { app, dialog, Menu, type MenuItem, type MenuItemConstructorOptions } from 'electron';
import { displayNameBlock, PLATFORM_NAME_BLOCK } from './appIdentityBlock';
import { provisionCliBlock } from './cliProvisionBlock';
import { showProblemsInFinderBlock } from './problemsBlock';

export function appMenuBarTemplateBlock(openWindow: () => void): (MenuItemConstructorOptions | MenuItem)[] {
  // macOS's own app menu, with this copy's name: the ready-made one would say the package's name.
  const macAppMenu: MenuItemConstructorOptions = {
    label: displayNameBlock(),
    submenu: [
      { role: 'about', label: `About ${displayNameBlock()}` },
      { type: 'separator' },
      { role: 'services' },
      { type: 'separator' },
      { role: 'hide', label: `Hide ${displayNameBlock()}` },
      { role: 'hideOthers' },
      { role: 'unhide' },
      { type: 'separator' },
      { role: 'quit', label: `Quit ${displayNameBlock()}` },
    ],
  };
  if (displayNameBlock() !== PLATFORM_NAME_BLOCK) {
    app.setAboutPanelOptions({ applicationName: displayNameBlock(), credits: `Built on ${PLATFORM_NAME_BLOCK} platform` });
  }
  return [
    process.platform === 'darwin' ? macAppMenu : { role: 'fileMenu' },
    {
      label: 'File',
      submenu: [
        {
          label: 'New Window',
          accelerator: 'CmdOrCtrl+N',
          click: openWindow,
        },
        { type: 'separator' },
        { role: 'close' },
      ],
    },
    { role: 'editMenu' },
    { role: 'viewMenu' },
    {
      label: 'Tools',
      submenu: [
        { label: process.platform === 'darwin' ? 'Show Error Log in Finder' : 'Show Error Log', click: () => showProblemsInFinderBlock() },
        {
          label: 'Install CLI Tool',
          click: async () => {
            try {
              // The same step every launch runs (cliProvisionBlock.ts), on demand.
              const result = await provisionCliBlock();
              if (result.errors.length > 0) throw new Error(result.errors.join('\n'));
              dialog.showMessageBox({
                type: 'info',
                title: 'CLI Installed',
                message: `thinkspc CLI installed successfully.`,
                detail: `CLI installed at ${result.shimPath}\n\nYou can now run 'thinkspc' from a terminal. It works on the vault selected in the app.\n\nIf the terminal says "command not found", add ~/.local/bin to your PATH.`,
              });
            } catch (err) {
              dialog.showErrorBox(
                'CLI Install Failed',
                err instanceof Error ? err.message : String(err),
              );
            }
          },
        },
      ],
    },
  ];
}

export function configureDockMenuBlock(openWindow: () => void): void {
  if (process.platform !== 'darwin') return;
  app.dock?.setMenu(
    Menu.buildFromTemplate([
      { label: 'New Window', accelerator: 'CmdOrCtrl+N', click: openWindow },
      { type: 'separator' },
      { role: 'quit', label: `Quit ${displayNameBlock()}` },
    ]),
  );
}
