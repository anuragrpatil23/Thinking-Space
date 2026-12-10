import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { getPath: () => '/tmp' }, safeStorage: { isEncryptionAvailable: () => false } }))

import {
  checkTabSecretRequestBlock,
  isTabSecretHostBlock,
  isTabSecretIdBlock,
  isTabSecretValueBlock,
} from '../electron/src/lego_blocks/tabSecretStoreBlock'

// The rule under test (docs/contracts/SECURITY.md): a tab's secret is sent
// only over https, only to the one host it was saved for.
describe('tab secret requests', () => {
  const request = (url: string, extra: Record<string, unknown> = {}) => checkTabSecretRequestBlock({ tab: 'weather', name: 'key', url, ...extra }, 'api.example.com')

  it('accepts https on the saved host', () => {
    const checked = request('https://api.example.com/v1/today?key={{secret}}', { headers: { Authorization: 'Bearer {{secret}}' }, method: 'post', body: '{}' })
    expect(checked.method).toBe('POST')
    expect(checked.url.hostname).toBe('api.example.com')
  })

  it('refuses any other host, including look-alikes and sub-domains', () => {
    for (const url of [
      'https://evil.example/v1',
      'https://api.example.com.evil.example/v1',
      'https://sub.api.example.com/v1',
      'https://example.com/v1',
      'https://api.example.com@evil.example/v1',
    ]) expect(() => request(url), url).toThrow()
  })

  it('refuses http, a port, a login part and odd methods', () => {
    expect(() => request('http://api.example.com/v1')).toThrow('https')
    expect(() => request('https://api.example.com:8443/v1')).toThrow()
    expect(() => request('https://user:pw@api.example.com/v1')).toThrow()
    expect(() => request('https://api.example.com/v1', { method: 'CONNECT' })).toThrow()
  })

  it('refuses headers that could redirect or split the request', () => {
    expect(() => request('https://api.example.com/v1', { headers: { Host: 'evil.example' } })).toThrow()
    expect(() => request('https://api.example.com/v1', { headers: { 'X-A': 'one\r\nHost: evil.example' } })).toThrow()
    expect(() => request('https://api.example.com/v1', { headers: { 'Bad Name': 'x' } })).toThrow()
  })

  it('accepts only plain ids, public host names and printable values', () => {
    expect(isTabSecretIdBlock('weather')).toBe(true)
    expect(isTabSecretIdBlock('../x')).toBe(false)
    expect(isTabSecretHostBlock('api.example.com')).toBe(true)
    for (const host of ['localhost', '127.0.0.1', 'printer.local', 'api.example.com:443', 'https://api.example.com', 'API.example.com']) {
      expect(isTabSecretHostBlock(host), host).toBe(false)
    }
    expect(isTabSecretValueBlock('sk-abc123')).toBe(true)
    expect(isTabSecretValueBlock('line\nbreak')).toBe(false)
    expect(isTabSecretValueBlock('')).toBe(false)
  })
})
