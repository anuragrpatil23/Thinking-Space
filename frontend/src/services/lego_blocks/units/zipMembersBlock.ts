import { configure, Uint8ArrayReader, Uint8ArrayWriter, ZipReader } from '@zip.js/zip.js'
import { DocumentProblemBlock, type DocumentOpenedWithBlock, type DocumentPasswordBlock } from './documentProblemBlock'

// Unpacks a zip in memory: every file in it, with its name (folders inside the
// zip kept in the name) and its bytes. Nothing is written to disk. A zip kept
// closed with a password (ZipCrypto or AES) is opened with the first saved
// password that works.
//
// Runs only in the document reader's sandboxed window (documentReaderEntry.ts).

export interface ZipMembersBlock {
  members: { name: string; bytes: Uint8Array }[]
  openedWith: DocumentOpenedWithBlock
}

/** Past these, a zip is refused rather than unpacked: a small file that unpacks huge is an attack. */
const MAX_MEMBERS = 2000
const MAX_TOTAL_BYTES = 512 * 1024 * 1024

configure({ useWebWorkers: false })

const isPasswordError = (error: unknown) => /password|encrypted/i.test(error instanceof Error ? error.message : String(error))

export async function readZipMembersBlock(bytes: Uint8Array, passwords: DocumentPasswordBlock[] = []): Promise<ZipMembersBlock> {
  if (!(bytes[0] === 0x50 && bytes[1] === 0x4b)) throw new DocumentProblemBlock('not-zip', 'This is not a zip file.')
  const reader = new ZipReader(new Uint8ArrayReader(bytes))
  try {
    let entries: Awaited<ReturnType<typeof reader.getEntries>>
    try {
      entries = await reader.getEntries()
    } catch (error) {
      throw new DocumentProblemBlock('unreadable', `This zip could not be read: ${error instanceof Error ? error.message : String(error)}`)
    }
    const files = entries.filter(entry => !entry.directory)
    if (files.length > MAX_MEMBERS) throw new DocumentProblemBlock('too-large', `This zip holds ${files.length} files; at most ${MAX_MEMBERS} are read.`)
    if (files.reduce((sum, entry) => sum + entry.uncompressedSize, 0) > MAX_TOTAL_BYTES) throw new DocumentProblemBlock('too-large', 'This zip unpacks to more than 512 MB.')

    // One password for the whole zip: the first that opens its first locked file.
    const locked = files.find(entry => entry.encrypted)
    let chosen: DocumentPasswordBlock | null = null
    if (locked) {
      for (const password of passwords) {
        try {
          await locked.getData!(new Uint8ArrayWriter(), { password: password.value, checkPasswordOnly: true })
          chosen = password
          break
        } catch (error) {
          if (!isPasswordError(error)) throw new DocumentProblemBlock('unreadable', `This zip could not be read: ${error instanceof Error ? error.message : String(error)}`)
        }
      }
      if (!chosen) throw new DocumentProblemBlock('needs-password', passwords.length ? 'None of the saved passwords opens this zip.' : 'This zip is protected by a password.')
    }

    const members: ZipMembersBlock['members'] = []
    for (const entry of files) {
      try {
        const data = await entry.getData!(new Uint8ArrayWriter(), entry.encrypted && chosen ? { password: chosen.value } : {})
        members.push({ name: entry.filename, bytes: data })
      } catch (error) {
        throw new DocumentProblemBlock(isPasswordError(error) ? 'needs-password' : 'unreadable', `"${entry.filename}" in this zip could not be read: ${error instanceof Error ? error.message : String(error)}`)
      }
    }
    return { members, openedWith: chosen ? { label: chosen.label } : 'none' }
  } finally {
    await reader.close().catch(() => undefined)
  }
}
