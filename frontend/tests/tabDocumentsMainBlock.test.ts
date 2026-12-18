import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { userData, electronMock } = vi.hoisted(() => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { mkdtempSync: mk } = require('node:fs') as typeof import('node:fs')
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { tmpdir: tmp } = require('node:os') as typeof import('node:os')
  const dir = mk(`${tmp()}/tab-doc-passwords-`)
  return {
    userData: dir,
    electronMock: () => ({
      app: { getPath: () => dir },
      // Stands in for the OS keychain: reversible, but not the plain text.
      safeStorage: {
        isEncryptionAvailable: () => true,
        encryptString: (text: string) => Buffer.from(text, 'utf-8').reverse(),
        decryptString: (bytes: Buffer) => Buffer.from(bytes).reverse().toString('utf-8'),
      },
      ipcMain: { handle: () => undefined },
      BrowserWindow: class {},
      net: {},
      session: {},
    }),
  }
})
// The main-process files resolve `electron` from electron/node_modules.
vi.mock('electron', electronMock)
vi.mock('../electron/node_modules/electron/index.js', electronMock)

import { isDocumentReaderRequestAllowedBlock } from '../electron/src/lego_blocks/documentReaderWindowBlock'
import {
  documentPasswordLabelsBlock,
  documentPasswordsForReaderBlock,
  removeDocumentPasswordBlock,
  saveDocumentPasswordBlock,
} from '../electron/src/lego_blocks/tabDocumentPasswordStoreBlock'
import { documentKindForPathBlock } from '../electron/src/lego_blocks/tabServicesIpcBlock'
import { readTabPdfTextOrch, readTabDocumentPasswordsOrch } from '@/services/orchestrators/tabDocumentsOrch'
import { registerTabDataFoldersBlock, resetTabDataFoldersBlock } from '@/services/lego_blocks/units/tabDataFoldersBlock'
import { DocumentProblemBlock } from '@/services/lego_blocks/units/documentProblemBlock'

// The rules under test (docs/contracts/SECURITY.md): document passwords are
// kept encrypted, scoped by tab, and handed out by label only; the reader
// window reaches nothing but its own files and the document it is given.

describe('document password store', () => {
  beforeEach(async () => {
    for (const label of await documentPasswordLabelsBlock('my-money')) await removeDocumentPasswordBlock('my-money', label)
  })

  it('keeps passwords per tab, lists labels only, and never writes them plainly', async () => {
    expect(await saveDocumentPasswordBlock('my-money', 'Finvasia – Rajeev', 'ABCDE1234F')).toBe(true)
    await saveDocumentPasswordBlock('my-money', 'Bank', ' with spaces ')
    await saveDocumentPasswordBlock('other-tab', 'Bank', 'other')
    expect(await documentPasswordLabelsBlock('my-money')).toEqual(['Bank', 'Finvasia – Rajeev'])
    expect(await documentPasswordsForReaderBlock('my-money')).toEqual([{ label: 'Bank', value: ' with spaces ' }, { label: 'Finvasia – Rajeev', value: 'ABCDE1234F' }])
    const onDisk = readFileSync(join(userData, 'secure-storage', 'tab-document-passwords.v1.json'), 'utf-8')
    expect(onDisk).not.toContain('ABCDE1234F')
    expect(onDisk).not.toContain('Finvasia')
  })

  it('an import does not replace a password already saved', async () => {
    await saveDocumentPasswordBlock('my-money', 'Bank', 'first')
    expect(await saveDocumentPasswordBlock('my-money', 'Bank', 'second', { onlyIfNew: true })).toBe(false)
    expect(await documentPasswordsForReaderBlock('my-money')).toEqual([{ label: 'Bank', value: 'first' }])
  })

  it('refuses bad tabs, labels and values', async () => {
    await expect(saveDocumentPasswordBlock('../etc', 'x', 'y')).rejects.toThrow(/tab id/)
    await expect(saveDocumentPasswordBlock('my-money', '', 'y')).rejects.toThrow(/label/)
    await expect(saveDocumentPasswordBlock('my-money', 'two\nlines', 'y')).rejects.toThrow(/label/)
    await expect(saveDocumentPasswordBlock('my-money', 'x', '')).rejects.toThrow(/password/)
  })
})

describe('the reader window', () => {
  const allowed = (url: string) => isDocumentReaderRequestAllowedBlock('ltm-app', url)
  it('reaches only its own page, scripts, character maps and the document it is given', () => {
    expect(allowed('ltm-app://reader/document-reader.html')).toBe(true)
    expect(allowed('ltm-app://reader/assets/documentReader-abc.js')).toBe(true)
    expect(allowed('ltm-app://reader/pdfjs/cmaps/UniJIS-UCS2-H.bcmap')).toBe(true)
    expect(allowed('ltm-app://reader/__document/3f2a')).toBe(true)
    for (const url of ['https://example.com/', 'ltm-app://reader/index.html', 'ltm-app://other/document-reader.html', 'ltm-app://reader/assets/../package.json', 'file:///etc/passwd', 'ltm-app://reader/assets/x.png', 'data:text/html,hi']) {
      expect(allowed(url), url).toBe(false)
    }
  })

  it('picks the reader from the file name', () => {
    expect(documentKindForPathBlock('a/b.PDF')).toBe('pdf')
    expect(documentKindForPathBlock('a/b.xls')).toBe('sheet')
    expect(documentKindForPathBlock('a/b.csv')).toBe('sheet')
    expect(documentKindForPathBlock('a/b.zip')).toBe('zip')
    expect(documentKindForPathBlock('a/b.docx')).toBeNull()
  })
})

describe('the page side', () => {
  beforeEach(() => {
    resetTabDataFoldersBlock()
    registerTabDataFoldersBlock('my-money', [{ path: 'Money' }])
  })

  it('says documents are read by the desktop app only, and has no passwords elsewhere', async () => {
    const problem = await readTabPdfTextOrch('my-money', { path: 'Money/a.pdf' }).catch((error: DocumentProblemBlock) => error)
    expect(problem).toBeInstanceOf(DocumentProblemBlock)
    expect((problem as DocumentProblemBlock).problem).toBe('not-desktop')
    expect(await readTabDocumentPasswordsOrch('my-money')).toEqual({ available: false, labels: [] })
  })
})
