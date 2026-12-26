import type { LidAwakeStateBlock } from './lidAwakeTypesBlock'
import { formatTabDayTimeBlock } from './tabFormatBlock'
import type { ThisMacAppBlock, ThisMacJobBlock, ThisMacLineBlock, ThisMacStateBlock, ThisMacSwitchBlock } from './thisMacTypesBlock'

// How everything that runs by itself on this Mac stands, in words: one row for each, for Settings (with its switch) and
// for the debug console (with its log). Both are drawn from this, so they cannot say different things.

export type ThisMacSwitchIdBlock = ThisMacSwitchBlock | 'lid' | `schedule:${string}`
export interface ThisMacRowBlock {
  id: string
  group: 'Keeping it going' | 'Claude sessions' | 'iPhone and iPad' | 'At set times' | 'Telling you'
  /** What the switch does. */
  label: string
  /** The thing itself, for a list without switches. */
  name: string
  says: string
  /** The same in a few words. */
  short: string
  tone: 'good' | 'bad' | 'off'
  /** What it is switched by; none for a row that only tells. */
  switch?: { id: ThisMacSwitchIdBlock; isOn: boolean; canChange: boolean }
  /** Trying again now can help. */
  canRenew?: boolean
  /** Said on top of the page: what is wrong, since when, and what to do. */
  problem?: { title: string; since: string | null; todo: string }
  /** Null: none is kept, there is only how it stands. */
  log: ThisMacLineBlock[] | null
}

const DAY = 24 * 60 * 60_000
const NOT_RUNNING = 'Switch it off and on again in Settings, This Mac.'
/** "today at 4:01 PM", "yesterday at 4:01 PM", "Dec 17 at 4:01 PM". */
const when = (at: string, now: Date) => {
  const words = formatTabDayTimeBlock(at, now)
  return words.includes(', ') ? words.replace(/, (?=\d+:)/, ' at ').replace('Yesterday', 'yesterday') : `today at ${words}`
}
const count = (number: number, one: string) => `${number} ${one}${number === 1 ? '' : 's'}`

/** A job that should run and does not, or whose last run ended badly. */
function jobProblem(job: ThisMacJobBlock, name: string): ThisMacRowBlock['problem'] {
  if (!job.isOn) return undefined
  if (!job.isLoaded) return { title: `${name} is switched on, but does not run`, since: null, todo: NOT_RUNNING }
  return job.isFailing ? { title: `${name} stops with an error`, since: job.log?.find(line => line.isBad)?.at ?? null, todo: 'Its log is in the debug console, This Mac.' } : undefined
}
const toneOf = (isOn: boolean, problem: unknown): ThisMacRowBlock['tone'] => (problem ? 'bad' : isOn ? 'good' : 'off')

function lidRow(lid: LidAwakeStateBlock): ThisMacRowBlock {
  const base = { id: 'lid', group: 'Keeping it going' as const, label: 'Keep working with the lid closed', name: 'Lid closed', log: null }
  if (!lid.can) return { ...base, tone: 'off', short: 'not on this Mac', says: { 'not-a-mac': 'Works on Macs only.', 'no-lid': 'This Mac has no lid.', development: 'Only in the installed app.' }[lid.why], switch: { id: 'lid', isOn: false, canChange: false } }
  return {
    ...base, tone: toneOf(lid.isOn, false), switch: { id: 'lid', isOn: lid.isOn, canChange: true },
    short: !lid.isOn ? 'off' : lid.isPluggedIn ? 'awake, on the charger' : 'sleeps as usual, on battery',
    says: lid.isOn && lid.isOlder ? 'On, with a helper from an older version. Switch it off and on to renew it.'
      : lid.isOn && !lid.isPluggedIn ? 'On battery now, so this Mac sleeps as usual.'
        : lid.isOn ? 'Plugged in, so this Mac stays awake: Sleep in the Apple menu does nothing then. A power bank counts as a charger, so unplug it before the Mac goes in a bag.'
          : 'On the charger only; on battery it sleeps after three minutes. Asks for your Mac’s password.',
  }
}

function memoryRow(memory: Extract<ThisMacStateBlock, { can: true }>['memory'], now: Date): ThisMacRowBlock {
  const problem = memory.isOn && !memory.canRun ? { title: 'Memory is not looked after', since: null, todo: 'It needs Apple’s command line tools: run “xcode-select --install” in Terminal.' } : jobProblem(memory, 'The memory guard')
  const last = memory.log?.find(({ text }) => /^stopped /.test(text))
  const size = last && /^stopped \d+ ([\d.]+) GB/.exec(last.text)?.[1]
  const did = last ? `Last stepped in ${when(last.at, now)}: stopped ${size ? `a job of ${Math.round(Number(size))} GB` : 'the local model'}.` : 'It has not had to step in yet.'
  return {
    id: 'memory', group: 'Keeping it going', label: 'Make room before the memory is full', name: 'Memory', tone: toneOf(memory.isOn, problem), problem, log: memory.log,
    switch: { id: 'memory', isOn: memory.isOn, canChange: memory.canRun || memory.isOn },
    short: !memory.isOn ? 'off' : problem ? 'does not run' : last ? `stepped in ${when(last.at, now)}` : 'never had to step in',
    says: !memory.canRun ? 'Needs Apple’s command line tools: run “xcode-select --install” in Terminal.'
      : memory.isOn ? did : 'Stops the local model first, then the newest large job a Claude session started. Never an app, never anything you started.',
  }
}

function sessionsRow(sessions: Extract<ThisMacStateBlock, { can: true }>['sessions'], now: Date): ThisMacRowBlock {
  const problem = jobProblem(sessions, 'Looking after sessions') ?? (sessions.isOn && sessions.problem ? { title: 'Claude sessions cannot be looked after', since: null, todo: sessions.problem } : undefined)
  const last = sessions.log?.find(({ text }) => /^(Brought back|Told)/.test(text))
  const open = sessions.open === null ? '' : sessions.open === 0 ? 'None is open now.' : `${count(sessions.open, 'session')} open now.`
  return {
    id: 'sessions', group: 'Claude sessions', label: 'Bring stopped sessions back', name: 'Claude sessions', tone: toneOf(sessions.isOn, problem), problem, log: sessions.log,
    switch: { id: 'sessions', isOn: sessions.isOn, canChange: true },
    short: !sessions.isOn ? 'off' : problem ? 'not looked after' : sessions.open === null ? 'on' : `${sessions.open} open`,
    says: !sessions.isOn ? 'After a crash, an error or a used-up limit they go on. It answers and approves nothing for you.'
      : [last ? `Last helped ${when(last.at, now)}.` : 'Nothing has stopped yet.', open, sessions.hasIterm ? '' : 'After a restart of the Mac it cannot open them again: that needs iTerm.'].filter(Boolean).join(' '),
  }
}

function modelRow(model: NonNullable<Extract<ThisMacStateBlock, { can: true }>['model']>): ThisMacRowBlock {
  const problem = model.isMakingRoom ? undefined : jobProblem(model, 'The local model')
  const folder = model.folder.split('/').pop() ?? model.folder
  const short = !model.isOn ? 'off' : model.isMakingRoom ? 'stopped to make room' : problem ? 'does not run' : 'running'
  return {
    id: 'model', group: 'Keeping it going', label: 'Local model', name: 'Local model', tone: toneOf(model.isOn, problem), problem, log: model.log, short,
    switch: { id: 'model', isOn: model.isOn, canChange: true },
    says: model.isMakingRoom ? `From ${folder}. Stopped to make room in the memory; it comes back by itself.` : `From ${folder}. ${!model.isOn ? 'Off: its memory is free.' : problem ? 'It does not run.' : 'Running.'}`,
  }
}

const daysLeft = (until: string, now: Date) => Math.floor((Date.parse(until) - now.getTime()) / DAY)

function appRow(app: ThisMacAppBlock, now: Date, log: ThisMacLineBlock[] | null): ThisMacRowBlock {
  const said = app.devices.map((device) => {
    const left = device.until === null ? null : daysLeft(device.until, now)
    const name = device.name || 'A device'
    const time = left === null ? 'not installed yet' : Date.parse(device.until!) <= now.getTime() ? 'has run out' : left === 0 ? 'less than a day left' : `${count(left, 'day')} left`
    const waits = /^(ready|due), waiting — /.test(device.says) ? device.says.replace(/^(ready|due), waiting — /, '') : ''
    return { device, name, left, time, waits, hasFailed: device.says.startsWith('✗') }
  })
  const bad = said.find(({ hasFailed, left }) => hasFailed || (left !== null && left < 1))
  const isSignedOut = bad?.device.says.includes('signed out')
  const problem = bad ? {
    title: bad.hasFailed ? `${app.name} on ${bad.name} cannot renew` : `${app.name} on ${bad.name} ${bad.time === 'has run out' ? 'has run out' : 'runs out today'}`,
    since: bad.device.badSince,
    todo: isSignedOut ? 'Sign in again in Xcode ▸ Settings ▸ Accounts; it goes on by itself.' : bad.hasFailed ? `${bad.device.says.replace(/^✗ /, '').replace(/^./, first => first.toUpperCase())}. Its log is in the debug console, This Mac.` : bad.waits ? `It waits: ${bad.waits}.` : 'Unlock it on the same Wi-Fi as this Mac.',
  } : undefined
  const least = said.filter(({ left }) => left !== null).sort((a, b) => a.left! - b.left!)[0]
  return {
    id: `app:${app.bundle}`, group: 'iPhone and iPad', label: app.name, name: app.name, tone: toneOf(true, problem), problem,
    log: (log ?? []).filter(({ text }) => text.startsWith(`${app.name} on `)).map(line => ({ ...line, text: line.text.slice(app.name.length + 4) })),
    short: least?.time ?? 'not installed yet',
    says: said.map(({ name, time, waits }) => `${name}: ${time}${waits ? ` (waits: ${waits})` : ''}.`).join(' '),
    // A profile of Apple's lasts seven days whatever one does, so before that there is nothing to renew.
    canRenew: said.some(({ hasFailed, left }) => hasFailed || left === null || left < 4),
  }
}

function telegramRow(telegram: Extract<ThisMacStateBlock, { can: true }>['telegram'], now: Date): ThisMacRowBlock {
  const base = { id: 'telegram', group: 'Telling you' as const, label: 'Telegram, when something fails', name: 'Telegram', log: null }
  if (!telegram) return { ...base, tone: 'off', short: 'not set up', says: 'No bot is set up on this Mac.' }
  const { isOn, okAt, failedSince, reason } = telegram
  const problem = isOn && failedSince && now.getTime() - Date.parse(failedSince) > DAY ? { title: 'Telegram cannot be reached', since: failedSince, todo: reason === 'http_401' ? 'Its bot’s key is no longer valid: put a new one in ~/.thinking-space/secrets.json.' : 'Messages about failures do not arrive. This page still shows them.' } : undefined
  return {
    ...base, tone: toneOf(isOn, problem), problem, switch: { id: 'telegram', isOn, canChange: true },
    short: !isOn ? 'off' : failedSince ? 'cannot be reached' : okAt ? `reached ${when(okAt, now)}` : 'on',
    says: !isOn ? 'Off: failures show only here.' : failedSince ? `Not reached since ${when(failedSince, now)}.` : `${okAt ? `Reached ${when(okAt, now)}. ` : ''}No message means all is well.`,
  }
}

/** Every row there is on this Mac, in the order they stand. */
export function thisMacRowsBlock(state: Extract<ThisMacStateBlock, { can: true }>, lid: LidAwakeStateBlock | null, now: Date): ThisMacRowBlock[] {
  const { memory, sessions, model, renew, telegram, health, schedules } = state
  const rows: ThisMacRowBlock[] = []
  if (lid) rows.push(lidRow(lid))
  rows.push(memoryRow(memory, now))
  if (model) rows.push(modelRow(model))
  rows.push(sessionsRow(sessions, now))
  if (renew) {
    const problem = jobProblem(renew, 'Renewing the apps')
    rows.push({
      id: 'renew', group: 'iPhone and iPad', label: 'Renew the apps before they run out', name: 'Renewing the apps', tone: toneOf(renew.isOn, problem), problem, log: renew.apps.length ? null : renew.log,
      switch: { id: 'renew', isOn: renew.isOn, canChange: true }, short: renew.isOn ? problem ? 'does not run' : 'on' : 'off',
      says: renew.isOn ? 'By itself while you use this Mac, from three days before.' : 'Off: each app stops opening when its days are over.',
    })
    rows.push(...renew.apps.map(app => appRow(app, now, renew.log)))
  }
  for (const { key, title, isOn, times, everyMinutes, lastAt, failures, lastError } of schedules) {
    const problem = isOn && failures > 0 ? { title: `${title} failed${failures > 1 ? ` ${failures} times` : ''}`, since: lastAt, todo: lastError ? `It says: ${lastError.slice(0, 160)}` : 'It is tried again at its next time.' } : undefined
    const at = times.length ? `At ${times.join(', ')}.` : everyMinutes ? `Every ${count(everyMinutes, 'minute')}.` : ''
    rows.push({
      id: `schedule:${key}`, group: 'At set times', label: title, name: title, tone: toneOf(isOn, problem), problem, switch: { id: `schedule:${key}`, isOn, canChange: true },
      short: !isOn ? 'off' : lastAt ? `ran ${when(lastAt, now)}` : 'has not run yet', says: [at, lastAt ? `Last ${when(lastAt, now)}.` : ''].filter(Boolean).join(' '),
      log: lastAt ? [{ at: lastAt, text: failures > 0 ? `Failed${lastError ? `: ${lastError}` : ''}` : 'Ran well', isBad: failures > 0 }] : [],
    })
  }
  rows.push(telegramRow(telegram, now))
  if (health) {
    const isLate = health.isOn && health.lastAt !== null && now.getTime() - Date.parse(health.lastAt) > 36 * 60 * 60_000
    const problem = isLate ? { title: 'The health check has stopped', since: health.lastAt, todo: NOT_RUNNING } : undefined
    rows.push({
      id: 'health', group: 'Telling you', label: 'Check every six hours that all this runs', name: 'Health check', tone: toneOf(health.isOn, problem), problem, log: null,
      switch: { id: 'health', isOn: health.isOn, canChange: true }, short: !health.isOn ? 'off' : health.lastAt ? `ran ${when(health.lastAt, now)}` : 'on',
      says: health.isOn ? `${health.lastAt ? `Last ${when(health.lastAt, now)}. ` : ''}It writes to Telegram when something here has stopped.` : 'Off: nothing tells you while the app is closed.',
    })
  }
  return rows
}

export const thisMacSinceBlock = (since: string | null, now: Date): string => (since ? `Since ${when(since, now)}. ` : '')
