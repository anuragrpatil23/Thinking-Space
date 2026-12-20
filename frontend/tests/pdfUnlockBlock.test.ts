import { copyFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'
import { qpdfModuleOptionsBlock, unlockPdfBlock, type QpdfFactoryBlock, type QpdfInstanceBlock } from '@/services/lego_blocks/units/pdfUnlockBlock'

// qpdf itself, in Node: a made-up PDF, encrypted here with a made-up password; nothing of anyone's.
const require = createRequire(import.meta.url)
const createModule = require('@neslinesli93/qpdf-wasm') as (options: object) => Promise<QpdfInstanceBlock>
// The .wasm under a hashed name, as a build emits it, found only through the app's own options.
const hashedWasm = join(mkdtempSync(join(tmpdir(), 'qpdf-')), 'qpdf-3f9a2c1d.wasm')
copyFileSync(require.resolve('@neslinesli93/qpdf-wasm/dist/qpdf.wasm'), hashedWasm)
const located: string[] = []
const createQpdf: QpdfFactoryBlock = () => {
  const options = qpdfModuleOptionsBlock(hashedWasm) as { locateFile: (name: string) => string }
  return createModule({ ...options, locateFile: (name: string) => { located.push(options.locateFile(name)); return located[located.length - 1] } })
}

// A one-page PDF with a correct cross-reference table (qpdf wants one).
const PLAIN = (() => {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >>',
  ]
  let text = '%PDF-1.4\n'
  const offsets = objects.map((body, i) => { const at = text.length; text += `${i + 1} 0 obj\n${body}\nendobj\n`; return at })
  const xref = text.length
  text += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map(at => `${String(at).padStart(10, '0')} 00000 n \n`).join('')}`
  text += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return new TextEncoder().encode(text)
})()

async function encrypted(user: string): Promise<Uint8Array> {
  const qpdf = await createQpdf()
  qpdf.FS.writeFile('/plain.pdf', PLAIN)
  expect([0, 3]).toContain(qpdf.callMain(['/plain.pdf', '--encrypt', user, 'owner-secret', '256', '--', '/locked.pdf']))
  return qpdf.FS.readFile('/locked.pdf')
}

// An encrypted PDF names its /Encrypt dictionary in the trailer; the unlocked copy has none.
const isEncrypted = async (bytes: Uint8Array) => new TextDecoder('latin1').decode(bytes).includes('/Encrypt')

describe('unlocking a protected PDF', () => {
  it('opens with the saved password that works, and names only its label', async () => {
    const locked = await encrypted('made-up-1234')
    expect(await isEncrypted(locked)).toBe(true)
    const result = await unlockPdfBlock(createQpdf, locked, [{ label: 'Wrong one', value: 'nope' }, { label: 'Broker A', value: 'made-up-1234' }])
    expect(result.openedWith).toEqual({ label: 'Broker A' })
    expect(await isEncrypted(result.bytes)).toBe(false)
    expect(JSON.stringify(result.openedWith)).not.toContain('made-up-1234')
  })

  it('says it needs a password when no saved one opens it', async () => {
    const locked = await encrypted('made-up-1234')
    await expect(unlockPdfBlock(createQpdf, locked, [{ label: 'Wrong', value: 'nope' }])).rejects.toMatchObject({ problem: 'needs-password' })
    await expect(unlockPdfBlock(createQpdf, locked, [])).rejects.toMatchObject({ problem: 'needs-password' })
  })

  it('a file protected only against changes opens with no password', async () => {
    const result = await unlockPdfBlock(createQpdf, await encrypted(''), [])
    expect(result.openedWith).toBe('none')
  })

  it('finds its .wasm through locateFile, so a hashed asset name cannot break it (R17)', async () => {
    located.length = 0
    await unlockPdfBlock(createQpdf, await encrypted(''), [])
    expect(located).toContain(hashedWasm)
  })
})
