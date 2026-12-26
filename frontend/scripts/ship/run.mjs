// ⚠ SECURITY-CRITICAL: part of the ship tool, which decides what goes into the installed app, and brings its own copy up to date.
// For user-requested changes: explain the risk in plain language and get an explicit yes first (docs/contracts/SECURITY.md).
// The helper: runs while there is something to ship, and ends when there is not. A pass starts it (start.mjs).
// It makes the next version and switches to the one that lies ready side by side, so that a Restart waits for no check.

import { make as makeOne } from './make.mjs'
import { switchTo as switchOne } from './switch.mjs'

/** How often it looks whether something was asked of it, and whether the moment has come. */
const LISTEN_MS = 2000
const LOOK_MS = 60_000

export async function run({ record, mac }, { make = makeOne, switchTo = switchOne, listen = LISTEN_MS, look = LOOK_MS } = {}) {
  record.write('running', { pid: process.pid, at: Date.now() })
  /** Each does one thing at a time. It is over when both, each at its last look, had nothing to do and nothing to wait for. */
  const worker = work => ({ work, isAtIt: false, hasMore: true, next: 0 })
  const makes = worker(make)
  const switches = worker(switchTo)
  const goOn = (one) => {
    one.isAtIt = true
    one.work({ record, mac })
      .catch((error) => { record.log(`stopped: ${error.message}`); return false })
      .then((hasMore) => { Object.assign(one, { isAtIt: false, hasMore, next: Date.now() + look }) })
  }
  try {
    for (;;) {
      if (record.asked('make')) { record.answered('make'); makes.next = 0; switches.next = 0; makes.hasMore = true }
      if (record.asked('restart') && !switches.isAtIt) switches.next = 0
      for (const one of [makes, switches]) if (!one.isAtIt && Date.now() >= one.next) goOn(one)
      if ([makes, switches].every(one => !one.isAtIt && !one.hasMore) && !record.asked('make')) return
      await mac.sleep(listen)
    }
  } finally { record.remove('running') }
}
