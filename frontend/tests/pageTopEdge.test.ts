import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { isDarkColorBlock } from '@/services/lego_blocks/units/pageTopColorBlock'

const SRC = join(__dirname, '../src')

function filesIn(folder: string): string[] {
  return readdirSync(folder).flatMap(name => {
    const path = join(folder, name)
    if (statSync(path).isDirectory()) return name === 'thinkingspace-personal' || name === 'my-tabs' ? [] : filesIn(path)
    return /\.(css|tsx?)$/.test(name) ? [path] : []
  })
}

describe('the top edge of the iPhone and iPad app', () => {
  it('knows the pages that need light words behind the clock', () => {
    expect(['#0e0f12', '#14161a'].map(isDarkColorBlock)).toEqual([true, true])
    expect(['#ffffff', '#f2e5cd', '#f2f2f7'].map(isDarkColorBlock)).toEqual([false, false, false])
  })

  // WebKit's own value is 0 for good on some loads, and the page then stands under the clock.
  it('takes the safe areas from --ltm-safe-*, which the shell writes, and not from WebKit', () => {
    const allowed = ['styles/base.css', 'services/orchestrators/uiLayoutOrch.ts']
    const found = filesIn(SRC)
      .filter(path => /env\(safe-area-inset-(top|right|bottom|left)/.test(readFileSync(path, 'utf8')))
      .map(path => path.slice(SRC.length + 1).split('\\').join('/'))
    expect(found.filter(path => !allowed.includes(path))).toEqual([])
  })
})
