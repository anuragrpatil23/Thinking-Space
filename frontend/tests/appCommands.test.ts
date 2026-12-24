import { expect, it } from 'vitest'
import commands from '../electron/src/lego_blocks/appCommands.json'

// The list the Mac's menu and the iPad's are both made from.
it('every command goes somewhere, and no key is given twice, on the Mac or the iPad', () => {
  for (const one of commands) expect(Boolean(one.route) || Boolean(one.key && one.code), one.id).toBe(true)
  for (const keys of [commands.map(one => one.key), commands.map(one => one.pad?.key ?? one.key)]) {
    const given = keys.filter(Boolean)
    expect(new Set(given).size).toBe(given.length)
  }
})
