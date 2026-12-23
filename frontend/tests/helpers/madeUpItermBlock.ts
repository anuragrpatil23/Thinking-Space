// An iTerm that does not exist, for tests of the AppleScripts the app sends.
// It runs the script line by line, with the one rule of AppleScript that bites:
// `w` in `repeat with w in windows` is "window 2", looked up again at every
// use, while the list of windows is in the order they lie on screen.

interface MadeUpWindow { id: number; tabs: string[][]; isInDock?: boolean }
interface Session { tty: string }
interface Tab { sessions: Session[]; current: Session }
interface Window { id: number; tabs: Tab[]; current: Tab; miniaturized: boolean }
/** Something a script names: looked up when it is used, not when it is named. */
type Ref = () => unknown

const MISSING = Symbol('missing value')
class Returned { constructor(readonly value: unknown) {} }

export function madeUpItermBlock(given: MadeUpWindow[], { ignoredSelections = 0 } = {}) {
  let windows: Window[] = given.map(({ id, tabs, isInDock }) => {
    const made = tabs.map((ttys) => { const sessions = ttys.map(tty => ({ tty })); return { sessions, current: sessions[0] } })
    return { id, tabs: made, current: made[0], miniaturized: isInDock ?? false }
  })
  let ignored = 0
  const newTabsIn: number[] = []
  /** The commands that got a window of their own. */
  const newWindows: string[] = []
  const toFront = (window: Window) => { windows = [window, ...windows.filter(other => other !== window)] }

  function select(thing: unknown) {
    if (ignored < ignoredSelections) { ignored += 1; return }
    for (const window of windows) {
      if (window === thing) toFront(window)
      for (const tab of window.tabs) {
        if (tab === thing) window.current = tab
        if (tab.sessions.includes(thing as Session)) tab.current = thing as Session
      }
    }
  }

  const list = (kind: string, owner: unknown): unknown[] =>
    (kind === 'window' ? windows : kind === 'tab' ? (owner as Window).tabs : (owner as Tab).sessions)

  function run(script: string, args: string[]): string {
    const names = new Map<string, Ref>([['argv', () => args]])
    const lines = script.split('\n').map(line => line.trim()).filter(Boolean)

    function value(text: string): unknown {
      const said = text.trim()
      let found: RegExpExecArray | null
      if (said === 'missing value') return MISSING
      if (/^".*"$/.test(said)) return said.slice(1, -1)
      if (/^\d+$/.test(said)) return Number(said)
      if (names.has(said)) return names.get(said)!()
      if ((found = /^\((.*)\)$/.exec(said))) return value(found[1])
      if ((found = /^count of (.*)$/.exec(said))) return (value(found[1]) as unknown[]).length
      if ((found = /^(window|tab|session) id (\S+)$/.exec(said))) {
        const id = value(found[2])
        const window = windows.find(one => one.id === id)
        if (!window) throw new Error(`Can't get window id ${String(id)}. (-1728)`)
        return window
      }
      if ((found = /^(window|tab|session|item) (\S+)(?: of (.*))?$/.exec(said))) {
        const owner = found[3] ? value(found[3]) : null
        const items = found[1] === 'item' ? owner as unknown[] : list(found[1], owner)
        const item = items[Number(value(found[2])) - 1]
        if (item === undefined) throw new Error(`Can't get ${said}. Invalid index. (-1719)`)
        return item
      }
      if ((found = /^(windows|tabs|sessions)(?: of (.*))?$/.exec(said))) {
        // Of many at once it gives a list in a list: the sessions of each tab.
        const kind = found[1].slice(0, -1)
        const owner = found[2] ? value(found[2]) : null
        return Array.isArray(owner) ? owner.map(one => list(kind, one)) : list(kind, owner)
      }
      if (said === 'current window') return windows[0]
      if ((found = /^current session of (.*)$/.exec(said))) return (value(found[1]) as Window).current.current
      if ((found = /^(id|tty|miniaturized) of (.*)$/.exec(said))) {
        const key = found[1]
        const owner = value(found[2])
        const read = (one: unknown): unknown => (Array.isArray(one) ? one.map(read) : (one as Record<string, unknown>)[key])
        return read(owner)
      }
      throw new Error(`The made-up iTerm does not know: ${said}`)
    }

    function holds(text: string): boolean {
      if (text.includes(' and ')) return text.split(' and ').every(holds)
      let found: RegExpExecArray | null
      if (text === 'application "iTerm" is not running') return false
      if ((found = /^(.*) contains (.*)$/.exec(text))) return (value(found[1]) as unknown[]).includes(value(found[2]))
      if ((found = /^(.*) is (.*)$/.exec(text))) return value(found[1]) === value(found[2])
      if ((found = /^(.*) > (.*)$/.exec(text))) return Number(value(found[1])) > Number(value(found[2]))
      return value(text) === true
    }

    /** The line that closes the block opened on this one. */
    function endOf(from: number, orElse = false): number {
      for (let at = from + 1, depth = 0; at < lines.length; at += 1) {
        if (depth === 0 && (lines[at].startsWith('end ') || (orElse && lines[at] === 'else'))) return at
        if (/^(repeat|on) |then$/.test(lines[at]) || /^tell .*"$/.test(lines[at])) depth += 1
        else if (lines[at].startsWith('end ')) depth -= 1
      }
      throw new Error('A block is not closed.')
    }

    function simple(line: string) {
      let found: RegExpExecArray | null
      if ((found = /^return (.*)$/.exec(line))) throw new Returned(value(found[1]))
      if ((found = /^set miniaturized of (.*) to false$/.exec(line))) {
        const window = value(found[1]) as Window
        window.miniaturized = false
        toFront(window)
      } else if ((found = /^set (\w+) to (.*)$/.exec(line))) {
        const held = value(found[2])
        names.set(found[1], () => held)
      } else if ((found = /^select (.*)$/.exec(line))) select(value(found[1]))
      else if ((found = /^tell (window id \w+) to create tab/.exec(line))) newTabsIn.push((value(found[1]) as Window).id)
      else if ((found = /^create window with default profile command (\w+)$/.exec(line))) newWindows.push(String(value(found[1])))
      else if (line !== 'activate' && !/^delay [\d.]+$/.test(line)) throw new Error(`The made-up iTerm does not know: ${line}`)
    }

    function block(from: number, to: number) {
      for (let at = from; at < to; at += 1) {
        const line = lines[at]
        let found: RegExpExecArray | null
        if ((found = /^repeat with (\w+) in (.*)$/.exec(line))) {
          const end = endOf(at)
          const [, name, where] = found
          const owner = where.includes(' of ') ? names.get(where.split(' of ')[1])! : () => null
          const kind = where.split(' ')[0].slice(0, -1)
          const many = list(kind, owner()).length
          for (let place = 0; place < many; place += 1) {
            names.set(name, () => list(kind, owner())[place])
            block(at + 1, end)
          }
          at = end
        } else if ((found = /^repeat with (\w+) from (.*) to (.*)$/.exec(line))) {
          const end = endOf(at)
          const name = found[1]
          const last = Number(value(found[3]))
          for (let number = Number(value(found[2])); number <= last; number += 1) {
            names.set(name, () => number)
            block(at + 1, end)
          }
          at = end
        } else if ((found = /^repeat (\d+) times$/.exec(line))) {
          const end = endOf(at)
          for (let time = 0; time < Number(found[1]); time += 1) block(at + 1, end)
          at = end
        } else if ((found = /^if (.*) then$/.exec(line))) {
          const other = endOf(at, true)
          const end = lines[other] === 'else' ? endOf(other) : other
          if (holds(found[1])) block(at + 1, other)
          else if (other !== end) block(other + 1, end)
          at = end
        } else if ((found = /^if (.*?) then (.*)$/.exec(line))) {
          if (holds(found[1])) simple(found[2])
        } else if (/^(on run|tell application)/.test(line)) {
          const end = endOf(at)
          block(at + 1, end)
          at = end
        } else simple(line)
      }
    }

    try { block(0, lines.length) } catch (stopped) {
      if (stopped instanceof Returned) return String(stopped.value)
      throw stopped
    }
    return ''
  }

  return { run, newTabsIn, newWindows, front: () => windows[0].current.current.tty }
}
