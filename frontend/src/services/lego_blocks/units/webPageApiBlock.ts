/** The part of the desktop bridge that is about web pages (electron/src/preload.ts). */
export interface WebPageApiBlock {
  /** A page the app made, printed to PDF: no scripts, nothing loaded from anywhere */
  exportedPagePdf?(html: string): Promise<{ bytesBase64: string }>
  /** The same shut window, with scripts: the pictures the page takes of itself. Data to be checked */
  exportedPageStills?(html: string, width: number, height: number): Promise<{ pictures?: Array<{ step: number; name: string; url: string; width: number; height: number }>; error?: string }>
  openExternal?(url: string): Promise<void>
  fetchText?(url: string, options?: { userAgent?: string }): Promise<{ status: number; body: string }>
  /** What the site answered for the page in this webview: 'check' is a "verify you are human" page */
  webviewPageAnswer?(guestId: number): Promise<'check' | 'page' | 'error' | null>
  /** Show this one page in its dark or light look, whatever the app's mode; null: follow the app again */
  webviewColorScheme?(guestId: number, scheme: 'dark' | 'light' | null): Promise<boolean>
}
