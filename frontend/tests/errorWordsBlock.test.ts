import { describe, expect, it } from 'vitest'
import { errorWordsBlock } from '@/services/lego_blocks/units/errorWordsBlock'

const fromMain = (words: string) => `Error invoking remote method 'vault:read': Error: ${words}`

describe('errorWordsBlock', () => {
  it.each([
    [fromMain("ENOENT: no such file or directory, open '/Volumes/Disk/Vault/a.md'"), /not there.*disk is not connected/],
    [fromMain('Unknown system error -11: Unknown system error -11, read'), /iCloud/],
    [fromMain('EIO: i/o error, read'), /disk does not answer/],
    [fromMain("EPERM: operation not permitted, open '/x'"), /privacy settings/],
    [fromMain('ENOSPC: no space left on device, write'), /full/],
    // The iPhone's own words
    ['Cannot enumerate /private/var/mobile/Library/Mobile Documents/Notes', /does not answer.*iCloud/],
    ['Cannot read Garden/beds.md: The operation couldn’t be completed. (NSPOSIXErrorDomain error 11.)', /does not answer.*iCloud/],
    ['The file “Garden” couldn’t be opened because you don’t have permission to view it.', /privacy settings/],
    ['Cannot read Garden/beds.md: The file “beds.md” couldn’t be opened because there is no such file.', /not there/],
    ['Failed to fetch', /internet/],
    ['getaddrinfo ENOTFOUND example.com', /internet/],
    ['Token has been expired or revoked.', /sign-in has run out/],
    ['invalid_grant', /sign-in has run out/],
    ["Expected ',' or ']' after array element in JSON at position 15", /damaged/],
    ['RSS fetch timed out after 20s', /too long/],
  ])('says %s in words', (raw, words) => {
    expect(errorWordsBlock(raw)).toMatch(words)
    expect(errorWordsBlock(raw)).not.toMatch(/E[A-Z]{3,}|invoking|JSON|Cannot|Garden/)
  })

  it('leaves a sentence written for a person alone, and only takes the desktop’s opening off', () => {
    for (const own of ['Google sign-in timed out. Please try again.', 'This file changed on disk while you were editing.', 'File already exists: a.md']) {
      expect(errorWordsBlock(own)).toBe(own)
      expect(errorWordsBlock(fromMain(own))).toBe(own)
    }
  })
})
