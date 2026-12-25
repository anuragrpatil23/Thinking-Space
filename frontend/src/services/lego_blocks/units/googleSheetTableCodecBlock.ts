import {
  createEmptyCellBlock,
  createEmptyTableDocumentBlock,
  normalizeTableDocumentBlock,
  type GoogleSheetDescriptorBlock,
  type TableDocumentBlock,
} from '@/services/lego_blocks/units/tableDocumentSchemaBlock'
import {
  extractGoogleSpreadsheetIdFromUrlBlock,
  googleFileFieldsBlock,
  parseGoogleDriveShortcutBlock,
} from '@/services/lego_blocks/units/googleDriveShortcutBlock'

interface GoogleSheetFilePayloadBlock {
  kind?: 'google_sheet'
  spreadsheetId?: string
  spreadsheet_id?: string
  sheet_id?: string
  fileId?: string
  file_id?: string
  title?: string
  name?: string
  openUrl?: string
  url?: string
  webViewLink?: string
  sheetName?: string
  sheet_name?: string
  range?: string
  accessToken?: string
  valueInputOption?: 'RAW' | 'USER_ENTERED'
  cached?: {
    activeSheetId?: string
    sheets?: Array<{
      id?: string
      name?: string
      rows?: string[][]
    }>
  }
}

export function resolveGoogleSheetOpenUrlBlock(descriptor: GoogleSheetDescriptorBlock | undefined): string | null {
  const openUrl = descriptor?.openUrl?.trim()
  if (openUrl) return openUrl
  const spreadsheetId = descriptor?.spreadsheetId?.trim()
  if (!spreadsheetId) return null
  return `https://docs.google.com/spreadsheets/d/${encodeURIComponent(spreadsheetId)}/edit`
}

export function decodeGoogleSheetFileBlock(text: string): TableDocumentBlock {
  const trimmed = stripUtf8BomBlock(text).trim()
  let payload: GoogleSheetFilePayloadBlock = {}
  if (trimmed) {
    try {
      payload = JSON.parse(trimmed) as GoogleSheetFilePayloadBlock
    } catch {
      // Treat malformed gsheet files as empty sheets so they remain editable.
      payload = {}
    }
  }
  const parsedShortcut = trimmed ? parseGoogleDriveShortcutBlock(trimmed) : null
  const openUrl = sanitizeBlock(payload.openUrl)
    || sanitizeBlock(payload.url)
    || sanitizeBlock(payload.webViewLink)
    || parsedShortcut?.url
  const spreadsheetId = sanitizeBlock(payload.spreadsheetId)
    || sanitizeBlock(payload.spreadsheet_id)
    || sanitizeBlock(payload.sheet_id)
    || sanitizeBlock(payload.fileId)
    || sanitizeBlock(payload.file_id)
    || parsedShortcut?.spreadsheetId
    || parsedShortcut?.fileId
    || (openUrl ? extractGoogleSpreadsheetIdFromUrlBlock(openUrl) ?? undefined : undefined)
  const sheetName = sanitizeBlock(payload.sheetName) || sanitizeBlock(payload.sheet_name)
  const title = sanitizeBlock(payload.title) || sanitizeBlock(payload.name) || parsedShortcut?.title

  const fallback = createEmptyTableDocumentBlock('gsheet')
  const cachedSheets = payload.cached?.sheets?.map((sheet, idx) => ({
    id: sheet.id || `sheet-${idx + 1}`,
    name: sheet.name || `Sheet${idx + 1}`,
    rows: (sheet.rows && sheet.rows.length > 0)
      ? sheet.rows.map(row => (row.length > 0 ? row : [''])).map(row => row.map(value => createEmptyCellBlock(value ?? '')))
      : [[createEmptyCellBlock('')]],
  })) ?? fallback.sheets

  return normalizeTableDocumentBlock({
    kind: 'gsheet',
    sheets: cachedSheets,
    activeSheetId: payload.cached?.activeSheetId || cachedSheets[0]?.id,
    google: {
      kind: 'google_sheet',
      spreadsheetId,
      title,
      openUrl,
      sheetName: sheetName || cachedSheets[0]?.name,
      range: payload.range,
      accessToken: payload.accessToken,
      valueInputOption: payload.valueInputOption || 'USER_ENTERED',
    },
  }, 'gsheet')
}

/** `before`: the file's text until now. What Google Drive wrote there stays in it, but not beside another sheet's id. */
export function encodeGoogleSheetFileBlock(document: TableDocumentBlock, before = ''): string {
  const google = document.google ?? { kind: 'google_sheet' }
  const payload: GoogleSheetFilePayloadBlock = {
    kind: 'google_sheet',
    spreadsheetId: google.spreadsheetId,
    title: google.title,
    openUrl: google.openUrl,
    sheetName: google.sheetName,
    range: google.range,
    accessToken: google.accessToken,
    valueInputOption: google.valueInputOption ?? 'USER_ENTERED',
    cached: {
      activeSheetId: document.activeSheetId,
      sheets: document.sheets.map((sheet) => ({
        id: sheet.id,
        name: sheet.name,
        rows: sheet.rows.map(row => row.map(cell => cell.value)),
      })),
    },
  }
  const known = decodeGoogleSheetFileBlock(before).google
  const kept = known?.spreadsheetId === google.spreadsheetId ? googleFileFieldsBlock(before, known?.openUrl === google.openUrl) : {}
  return `${JSON.stringify({ ...kept, ...payload }, null, 2)}\n`
}

function sanitizeBlock(value: string | undefined): string | undefined {
  const trimmed = value?.trim()
  return trimmed ? trimmed : undefined
}

function stripUtf8BomBlock(input: string): string {
  return input.charCodeAt(0) === 0xfeff ? input.slice(1) : input
}
