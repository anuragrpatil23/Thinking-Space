// ⚠ SECURITY-CRITICAL — what a web page shown in the app may do: the permissions it gets, that it loads no
// file of this computer, and the window a popup of it opens in (no preload, no Node, sandboxed). For
// user-requested changes: explain the risk in plain language and get an explicit yes first
// (docs/contracts/SECURITY.md § Security-critical files).

import { app, BrowserWindow, session, type Session } from 'electron';
import { attachWebviewContextMenuBlock } from './contextMenusBlock';
import { refuseFilesInSessionBlock, SHUT_WEB_PREFERENCES_BLOCK } from './windowGuardBlock';

// The partition used by all <webview> tags in the web tab.
// Must match LINK_WEBVIEW_PARTITION in UrlDocumentBlock.tsx.
const WEBVIEW_PARTITION = 'persist:thinking-space-links';
const WEBVIEW_ALLOWED_PERMISSIONS = new Set([
  'media',
  'mediaKeySystem',
  'notifications',
  'fullscreen',
  'pointerLock',
  'clipboard-read',
  'clipboard-write',
  'clipboard-sanitized-write',
]);
const configuredWebviewSessions = new WeakSet<Session>();

function configureWebviewSessionPermissions(targetSession: Session): void {
  if (configuredWebviewSessions.has(targetSession)) return;
  configuredWebviewSessions.add(targetSession);
  refuseFilesInSessionBlock(targetSession);

  targetSession.setPermissionCheckHandler((_webContents, permission) => {
    return WEBVIEW_ALLOWED_PERMISSIONS.has(permission);
  });

  targetSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    callback(WEBVIEW_ALLOWED_PERMISSIONS.has(permission));
  });
}

/**
 * Create a popup BrowserWindow that shares the webview session so cookies
 * and auth carry over. Loads the URL directly — no nested webview needed.
 */
function createWebviewPopupWindowBlock(url: string, openerSession?: Session): void {
  const popup = new BrowserWindow({
    width: 1100,
    height: 750,
    webPreferences: {
      // Use the opening webview's session so popups keep the cookies of the
      // profile-specific web partition, not always the default one.
      ...SHUT_WEB_PREFERENCES_BLOCK,
      session: openerSession ?? session.fromPartition(WEBVIEW_PARTITION),
      spellcheck: true,
    },
  });

  const cleanUa = popup.webContents.getUserAgent()
    .replace(/\s*Electron\/[\d.]+/g, '')
    .replace(/\s*Thinking Space\/[\d.]+/g, '')
    .trim();
  popup.webContents.setUserAgent(cleanUa);

  attachWebviewContextMenuBlock(popup.webContents);

  // Show the live URL in the window title so the user can see where they are.
  popup.setTitle(url);
  popup.webContents.on('did-navigate', (_e, newUrl) => { popup.setTitle(newUrl); });
  popup.webContents.on('did-navigate-in-page', (_e, newUrl, isMainFrame) => {
    if (isMainFrame) popup.setTitle(newUrl);
  });

  void popup.loadURL(url);
}

/**
 * Allow media-related permissions for webview sessions so that
 * sites like Spotify (which use EME/Widevine via the mediaKeySystem API) and
 * YouTube can play audio/video without silent permission denials.
 *
 * We allow: media, mediaKeySystem (DRM/EME), notifications, fullscreen, pointerLock.
 * We deny:  geolocation and anything else. `media` is also the camera and the microphone (SECURITY.md).
 */
export function setupWebviewSessionPermissions(): void {
  configureWebviewSessionPermissions(session.fromPartition(WEBVIEW_PARTITION));

  app.on('web-contents-created', (_event, webContents) => {
    if (webContents.getType() !== 'webview') return;
    attachWebviewContextMenuBlock(webContents);
    configureWebviewSessionPermissions(webContents.session);

    // Deny Electron's automatic popup (which uses the wrong session) and
    // create our own BrowserWindow with the explicit webview session object.
    const webviewSession = webContents.session;
    webContents.setWindowOpenHandler(({ url }) => {
      setImmediate(() => createWebviewPopupWindowBlock(url, webviewSession));
      return { action: 'deny' };
    });
  });
}
