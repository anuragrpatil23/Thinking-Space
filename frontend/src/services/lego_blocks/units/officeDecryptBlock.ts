import { cbc, ecb } from '@noble/ciphers/aes.js'
import { sha1 } from '@noble/hashes/legacy.js'
import { sha256, sha384, sha512 } from '@noble/hashes/sha2.js'
import { CFB } from 'xlsx'

// Opens a password-protected Office file (.xlsx, .docx …): an OLE container
// holding `EncryptionInfo` and `EncryptedPackage`, as Excel writes when a file
// is saved with "Encrypt with password". Both schemes of ECMA-376 / [MS-OFFCRYPTO]
// are handled: Agile (Office 2010 and later, and most generated statements)
// and Standard (Office 2007). The result is the plain .xlsx (a zip).
//
// Runs only in the document reader's sandboxed window (documentReaderEntry.ts).
// Pure: bytes and a password in, bytes out. No WebCrypto, because AES-CBC
// there insists on padding these streams do not have.

export class OfficePasswordBlock extends Error {
  constructor() {
    super('That password does not open this file.')
  }
}

type Hash = (data: Uint8Array) => Uint8Array
const HASHES: Record<string, Hash> = { SHA1: sha1, 'SHA-1': sha1, SHA256: sha256, 'SHA-256': sha256, SHA384: sha384, 'SHA-384': sha384, SHA512: sha512, 'SHA-512': sha512 }

const concat = (...parts: Uint8Array[]): Uint8Array => {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0))
  let at = 0
  for (const part of parts) { out.set(part, at); at += part.length }
  return out
}
const uint32le = (value: number): Uint8Array => { const out = new Uint8Array(4); new DataView(out.buffer).setUint32(0, value, true); return out }
const utf16le = (text: string): Uint8Array => { const out = new Uint8Array(text.length * 2); for (let i = 0; i < text.length; i += 1) { const code = text.charCodeAt(i); out[2 * i] = code & 0xff; out[2 * i + 1] = code >> 8 } return out }
const fromBase64 = (text: string): Uint8Array => Uint8Array.from(atob(text), char => char.charCodeAt(0))
const sameBytes = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((byte, i) => byte === b[i])
/** Cut to `size` bytes, or pad with `fill` to reach it. */
const fit = (bytes: Uint8Array, size: number, fill: number): Uint8Array => {
  if (bytes.length >= size) return bytes.slice(0, size)
  const out = new Uint8Array(size).fill(fill)
  out.set(bytes)
  return out
}

function streams(bytes: Uint8Array): { info: Uint8Array; pkg: Uint8Array } | null {
  let container: ReturnType<typeof CFB.read>
  try {
    container = CFB.read(bytes, { type: 'array' })
  } catch {
    return null
  }
  const find = (name: string) => CFB.find(container, name)?.content as Uint8Array | number[] | undefined
  const info = find('EncryptionInfo')
  const pkg = find('EncryptedPackage')
  if (!info || !pkg) return null
  return { info: Uint8Array.from(info), pkg: Uint8Array.from(pkg) }
}

/** Whether these bytes are an encrypted Office file (and so need a password). */
export function isEncryptedOfficeFileBlock(bytes: Uint8Array): boolean {
  const OLE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]
  return OLE.every((byte, i) => bytes[i] === byte) && streams(bytes) !== null
}

const packageSize = (pkg: Uint8Array): number => {
  const view = new DataView(pkg.buffer, pkg.byteOffset, 8)
  return view.getUint32(0, true) + view.getUint32(4, true) * 2 ** 32
}

// ── Agile (version 4.4): XML parameters, iterated hash, AES-CBC per 4096-byte segment ──

const BLOCK_VERIFIER_INPUT = Uint8Array.from([0xfe, 0xa7, 0xd2, 0x76, 0x3b, 0x4b, 0x9e, 0x79])
const BLOCK_VERIFIER_HASH = Uint8Array.from([0xd7, 0xaa, 0x0f, 0x6d, 0x30, 0x61, 0x34, 0x4e])
const BLOCK_KEY = Uint8Array.from([0x14, 0x6e, 0x0b, 0xe7, 0xab, 0xac, 0xd0, 0xd6])

interface AgileParams {
  keyData: { salt: Uint8Array; hash: Hash; blockSize: number; keyBytes: number }
  key: { salt: Uint8Array; hash: Hash; spinCount: number; keyBytes: number; blockSize: number; verifierInput: Uint8Array; verifierHash: Uint8Array; keyValue: Uint8Array }
}

function attr(xml: string, element: string, name: string): string {
  const tag = new RegExp(`<(?:\\w+:)?${element}\\b[^>]*>`).exec(xml)?.[0]
  const value = tag && new RegExp(`\\b${name}="([^"]*)"`).exec(tag)?.[1]
  if (value === undefined || value === null) throw new Error(`This file's encryption is missing ${element}.${name}.`)
  return value
}

function agileParams(info: Uint8Array): AgileParams {
  const xml = new TextDecoder().decode(info.subarray(8))
  const hashOf = (element: string) => {
    const hash = HASHES[attr(xml, element, 'hashAlgorithm')]
    if (!hash) throw new Error(`This file uses a hash this reader does not know (${attr(xml, element, 'hashAlgorithm')}).`)
    return hash
  }
  const cipher = (element: string) => {
    if (attr(xml, element, 'cipherAlgorithm') !== 'AES' || attr(xml, element, 'cipherChaining') !== 'ChainingModeCBC') throw new Error('This file uses a cipher this reader does not know.')
  }
  cipher('keyData')
  cipher('encryptedKey')
  return {
    keyData: { salt: fromBase64(attr(xml, 'keyData', 'saltValue')), hash: hashOf('keyData'), blockSize: Number(attr(xml, 'keyData', 'blockSize')), keyBytes: Number(attr(xml, 'keyData', 'keyBits')) / 8 },
    key: {
      salt: fromBase64(attr(xml, 'encryptedKey', 'saltValue')),
      hash: hashOf('encryptedKey'),
      spinCount: Number(attr(xml, 'encryptedKey', 'spinCount')),
      keyBytes: Number(attr(xml, 'encryptedKey', 'keyBits')) / 8,
      blockSize: Number(attr(xml, 'encryptedKey', 'blockSize')),
      verifierInput: fromBase64(attr(xml, 'encryptedKey', 'encryptedVerifierHashInput')),
      verifierHash: fromBase64(attr(xml, 'encryptedKey', 'encryptedVerifierHashValue')),
      keyValue: fromBase64(attr(xml, 'encryptedKey', 'encryptedKeyValue')),
    },
  }
}

function decryptAgile(info: Uint8Array, pkg: Uint8Array, password: string): Uint8Array {
  const { keyData, key } = agileParams(info)
  if (!(key.spinCount > 0 && key.spinCount <= 10_000_000)) throw new Error('This file asks for an unreasonable amount of work to open.')
  let hashed = key.hash(concat(key.salt, utf16le(password)))
  for (let i = 0; i < key.spinCount; i += 1) hashed = key.hash(concat(uint32le(i), hashed))
  const derive = (block: Uint8Array) => fit(key.hash(concat(hashed, block)), key.keyBytes, 0x36)
  const open = (block: Uint8Array, data: Uint8Array) => cbc(derive(block), fit(key.salt, key.blockSize, 0x36), { disablePadding: true }).decrypt(data)

  const verifierInput = open(BLOCK_VERIFIER_INPUT, key.verifierInput)
  const verifierHash = open(BLOCK_VERIFIER_HASH, key.verifierHash)
  const expected = key.hash(fit(verifierInput, key.blockSize, 0))
  if (!sameBytes(expected, verifierHash.subarray(0, expected.length))) throw new OfficePasswordBlock()

  const secret = open(BLOCK_KEY, key.keyValue).subarray(0, keyData.keyBytes)
  const size = packageSize(pkg)
  const body = pkg.subarray(8)
  const out = new Uint8Array(Math.ceil(body.length / 4096) * 4096)
  for (let segment = 0, at = 0; at < body.length; segment += 1, at += 4096) {
    const iv = fit(keyData.hash(concat(keyData.salt, uint32le(segment))), keyData.blockSize, 0x36)
    const chunk = body.subarray(at, Math.min(at + 4096, body.length))
    out.set(cbc(secret, iv, { disablePadding: true }).decrypt(chunk), at)
  }
  return out.subarray(0, size)
}

// ── Standard (version 3.2 / 4.2): binary header, SHA-1 ×50,000, AES-ECB ──

function decryptStandard(info: Uint8Array, pkg: Uint8Array, password: string): Uint8Array {
  const view = new DataView(info.buffer, info.byteOffset, info.byteLength)
  const headerSize = view.getUint32(8, true)
  const header = 12
  const algId = view.getUint32(header + 8, true)
  const keyBits = view.getUint32(header + 16, true)
  if (algId !== 0x660e && algId !== 0x660f && algId !== 0x6610) throw new Error('This file uses a cipher this reader does not know.')
  let at = header + headerSize
  const saltSize = view.getUint32(at, true)
  const salt = info.subarray(at + 4, at + 4 + saltSize)
  at += 4 + saltSize
  const encryptedVerifier = info.subarray(at, at + 16)
  const encryptedVerifierHash = info.subarray(at + 20, at + 20 + 32)

  let hashed = sha1(concat(salt, utf16le(password)))
  for (let i = 0; i < 50_000; i += 1) hashed = sha1(concat(uint32le(i), hashed))
  const final = sha1(concat(hashed, uint32le(0)))
  const pad = (fill: number) => { const buf = new Uint8Array(64).fill(fill); for (let i = 0; i < final.length; i += 1) buf[i] ^= final[i]; return sha1(buf) }
  const key = concat(pad(0x36), pad(0x5c)).subarray(0, keyBits / 8)

  const aes = ecb(key, { disablePadding: true })
  const verifier = aes.decrypt(encryptedVerifier)
  const verifierHash = ecb(key, { disablePadding: true }).decrypt(encryptedVerifierHash)
  if (!sameBytes(sha1(verifier), verifierHash.subarray(0, 20))) throw new OfficePasswordBlock()

  const body = pkg.subarray(8)
  const whole = body.subarray(0, Math.floor(body.length / 16) * 16)
  return ecb(key, { disablePadding: true }).decrypt(whole).subarray(0, packageSize(pkg))
}

/**
 * The plain file inside an encrypted Office file. Throws OfficePasswordBlock
 * when the password is wrong, and a plain Error when the file is not one this
 * reader can open.
 */
export function decryptOfficeFileBlock(bytes: Uint8Array, password: string): Uint8Array {
  const found = streams(bytes)
  if (!found) throw new Error('This is not an encrypted Office file.')
  const major = found.info[0] | (found.info[1] << 8)
  const minor = found.info[2] | (found.info[3] << 8)
  if (major === 4 && minor === 4) return decryptAgile(found.info, found.pkg, password)
  if ((major === 3 || major === 4) && minor === 2) return decryptStandard(found.info, found.pkg, password)
  throw new Error(`This file uses an encryption this reader does not know (version ${major}.${minor}).`)
}
