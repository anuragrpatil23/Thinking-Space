import * as fs from 'node:fs'
import * as path from 'node:path'
import { PAGE_SETTINGS_BLOCK } from '../../../../electron/src/lego_blocks/pageSettingsCatalogBlock'
import { DEFAULT_PROFILE_ID_BLOCK } from '../../../../electron/src/lego_blocks/profileRegistryCoreBlock'
import { readSettingWordsBlock, sameSettingValueBlock, saySettingKindBlock, showSettingValueBlock } from '../../../../electron/src/lego_blocks/settingValueBlock'
import { REREAD_SETTINGS_BLOCK, createSettingsQueueBlock, settingsQueueRootBlock } from '../../../../electron/src/lego_blocks/settingsQueueCoreBlock'
import type { SettingAnswerBlock, SettingsToolResult, SettingsToolsBlock } from '../units/settingsCapabilityBlock'
import { HELD_SETTINGS_BLOCK, soundsLikeSecretBlock, type HeldSettingBlock } from '../units/settingsNotForAgentsBlock'
import type { FileSettingBlock } from './settingFileBlock'
import { createSettingsFilesBlock } from './settingsFilesBlock'

// `thinkspc settings list | get | set`, for an agent working for the person on
// this Mac. Two kinds of setting:
//
// - kept in a file (settingsFilesBlock.ts): written here, then the app is told to
//   read it again, and the file is looked at once more after that;
// - kept by the page (pageSettingsCatalogBlock.ts): left in the queue
//   (settingsQueueCoreBlock.ts), which the app takes at once or at its next start.

export interface SettingsToolsDepsBlock {
  home: string
  userData: string
  /** The default profile's folder. */
  vaultRoot: string
  /** Whether the app is open, so its answer is worth waiting for. */
  isAppRunning?: () => boolean
  /** How long to wait for it. */
  waitMs?: number
}

const LONGEST_IN_LIST = 90
const TRIES = 3

/** The app holds this link, which names its process, while it is open. */
export function isAppRunningBlock(userData: string): boolean {
  try {
    const pid = Number(/-(\d+)$/.exec(fs.readlinkSync(path.join(userData, 'SingletonLock')))?.[1])
    if (!pid) return false
    process.kill(pid, 0)
    return true
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM'
  }
}

const isPageSetting = (name: string) => Object.prototype.hasOwnProperty.call(PAGE_SETTINGS_BLOCK, name)
const valueWords = (answer: SettingAnswerBlock, isWhole: boolean) => {
  const words = answer.value === undefined
    ? (isPageSetting(answer.name) || answer.name.startsWith('secrets.') ? 'not known until the app has run' : '-')
    : showSettingValueBlock(answer.value)
  const cut = !isWhole && words.length > LONGEST_IN_LIST ? `${words.slice(0, LONGEST_IN_LIST)}…` : words
  return 'waiting' in answer ? `${cut}, and ${showSettingValueBlock(answer.waiting)} waiting for the app` : cut
}

/** All of them are many: what each may be is said for those that were asked for. */
function listReport(settings: SettingAnswerBlock[], isAskedFor: boolean): string {
  return [
    ...settings.map(answer => isAskedFor
      ? `${answer.name} = ${valueWords(answer, false)}\n    ${answer.label} · ${answer.allowed ?? answer.shows} · ${answer.where}${answer.allowed ? ` · shows ${answer.shows}` : ''}`
      : `${answer.name} = ${valueWords(answer, false)} · ${answer.label}`),
    '',
    ...(isAskedFor ? [] : ['What each may be, where it is kept and when a change shows: thinkspc settings list <first word, like appearance>.']),
    'Change one: thinkspc settings set <name> <value>. An iPhone or iPad follows what is kept in the vault; what it keeps itself is changed on it.',
  ].join('\n')
}

export function createSettingsToolsBlock(deps: SettingsToolsDepsBlock): SettingsToolsBlock {
  const { home, userData } = deps
  const queue = createSettingsQueueBlock(settingsQueueRootBlock(home))
  const isAppRunning = deps.isAppRunning ?? (() => isAppRunningBlock(userData))
  const short = (file: string) => (file.startsWith(`${home}${path.sep}`) ? `~${file.slice(home.length)}` : file)

  /** The profile asked for, by id or name, and the settings files as it has them. */
  function open(asked: string | undefined) {
    const first = createSettingsFilesBlock({ home, userData, vaultRoot: deps.vaultRoot })
    if (!asked || asked === DEFAULT_PROFILE_ID_BLOCK) return { profile: DEFAULT_PROFILE_ID_BLOCK, files: first }
    const profiles = first.profiles()
    const found = profiles.find(one => one.id === asked) ?? profiles.find(one => one.name.toLowerCase() === asked.toLowerCase())
    if (!found) throw new Error(`There is no profile "${asked}". There is: ${profiles.map(one => `${one.name} (${one.id})`).join(', ')}.`)
    const vaultRoot = first.rootOf(found) ?? deps.vaultRoot
    return { profile: found.id, files: createSettingsFilesBlock({ home, userData, vaultRoot }) }
  }


  function sayPageSetting(profile: string, name: string): SettingAnswerBlock {
    const setting = PAGE_SETTINGS_BLOCK[name]
    const waiting = queue.waiting(profile).changes.filter(change => change.name === name).pop()
    return {
      name, label: setting.label, value: queue.now(profile)?.values[name],
      ...(waiting ? { waiting: waiting.value } : {}),
      allowed: saySettingKindBlock(setting.kind), where: 'in the app, on this device', shows: setting.needs ? `after ${setting.needs}` : 'at once',
    }
  }
  function sayFileSetting(setting: FileSettingBlock): SettingAnswerBlock {
    let value: unknown
    try { value = setting.read?.() } catch (error) { value = `cannot be read: ${error instanceof Error ? error.message : String(error)}` }
    return {
      name: setting.name, label: setting.label, value, allowed: saySettingKindBlock(setting.kind), where: short(setting.file),
      shows: setting.read ? (setting.needs ? `after ${setting.needs}` : 'at once') : 'it does this, and has no value',
    }
  }
  function sayHeld(profile: string, held: HeldSettingBlock): SettingAnswerBlock {
    const now = queue.now(profile)
    let value: unknown
    if (held.file) value = fs.existsSync(path.join(userData, held.file)) ? 'saved' : 'not saved'
    else if (held.isSecret) value = now ? (now.secrets[held.name] ? 'saved' : 'not saved') : undefined
    else if (held.name === 'tabs.engines') {
      try { value = Object.keys(JSON.parse(fs.readFileSync(path.join(userData, 'engines.json'), 'utf-8')) as object) } catch { value = [] }
    }
    return { name: held.name, label: held.label, value, where: `only the person, in ${held.place}`, shows: held.why }
  }

  const sayWhole = (answer: SettingAnswerBlock, more: string[] = []): SettingsToolResult => ({
    report: [
      `${answer.name} = ${valueWords(answer, true)}`,
      ...(answer.allowed ? [`  may be: ${answer.allowed}`] : []),
      `  kept: ${answer.where}`,
      `  ${answer.allowed ? 'a change shows' : 'why'}: ${answer.shows}`,
      ...more.map(line => `  ${line}`),
    ].join('\n'),
    settings: [answer],
  })

  function refuseHeld(name: string): never {
    const held = HELD_SETTINGS_BLOCK.find(one => one.name === name)
    if (held) throw new Error(`${held.label}: only the person can do this, in ${held.place}. ${held.why}`)
    if (soundsLikeSecretBlock(name)) throw new Error('Keys, tokens, passwords and sign-ins are not set from here. The person types them in the app: Settings, Accounts.')
    throw new Error(`There is no setting "${name}". See: thinkspc settings list.`)
  }

  const isTaken = async (profile: string, id: string): Promise<boolean> => {
    const until = Date.now() + (deps.waitMs ?? 4000)
    while (queue.isWaiting(profile, id)) {
      if (Date.now() >= until) return false
      await new Promise(resolve => { setTimeout(resolve, 40) })
    }
    return true
  }

  async function setPageSetting(profile: string, name: string, words: string): Promise<SettingsToolResult> {
    const value = readSettingWordsBlock(PAGE_SETTINGS_BLOCK[name].kind, words)
    const id = await queue.add(profile, name, value)
    if (!isAppRunning() || !(await isTaken(profile, id))) {
      return sayWhole(sayPageSetting(profile, name), [isAppRunning()
        ? 'The app is open but has not taken it: no window of this profile is open, or it is an older version. It is taken at the next start.'
        : 'The app is closed. It takes the change when it next opens, before it shows anything.'])
    }
    const refusal = queue.refusal(profile, name)
    if (refusal !== null) throw new Error(`The app did not take it. ${refusal}`)
    const answer = { ...sayPageSetting(profile, name), value }
    return sayWhole(answer, ['The app has it.'])
  }

  async function setFileSetting(profile: string, setting: FileSettingBlock, words: string): Promise<SettingsToolResult> {
    const value = readSettingWordsBlock(setting.kind, words)
    const isKept = () => !setting.read || (setting.isKept ?? sameSettingValueBlock)(setting.read(), value)
    let told = false
    for (let attempt = 1; ; attempt += 1) {
      await setting.write(value)
      if (isAppRunning()) {
        const id = await queue.add(profile, REREAD_SETTINGS_BLOCK)
        told = await isTaken(profile, id)
        if (!told) await queue.done(profile, id) // nobody to read it again; it is read at the next start anyway
      }
      // The app may have been in the middle of a save of its own, begun before this one.
      if (isKept()) break
      if (attempt >= TRIES || !setting.read) throw new Error(`Something else keeps changing ${short(setting.file)}, and the value did not stay. Try again.`)
    }
    return sayWhole(sayFileSetting(setting), told ? ['The app has read it again.'] : [])
  }

  return {
    'settings.list': async ({ of, profile: asked }) => {
      const { profile, files } = open(asked)
      const all = [
        ...Object.keys(PAGE_SETTINGS_BLOCK).map(name => sayPageSetting(profile, name)),
        ...files.all().map(sayFileSetting),
        ...HELD_SETTINGS_BLOCK.map(held => sayHeld(profile, held)),
      ].sort((a, b) => (a.name < b.name ? -1 : 1))
      const wanted = of ? all.filter(answer => answer.name === of || answer.name.startsWith(`${of}.`)) : all
      if (wanted.length === 0) throw new Error(`No setting starts with "${of}". The first words are: ${[...new Set(all.map(answer => answer.name.split('.')[0]))].join(', ')}.`)
      return {
        report: listReport(wanted, Boolean(of)),
        settings: wanted,
      }
    },

    'settings.get': async ({ name, profile: asked }) => {
      const { profile, files } = open(asked)
      if (isPageSetting(name)) {
        const refusal = queue.refusal(profile, name)
        return sayWhole(sayPageSetting(profile, name), refusal ? [`The app did not take the last change. ${refusal}`] : [])
      }
      const held = HELD_SETTINGS_BLOCK.find(one => one.name === name)
      if (held) return sayWhole(sayHeld(profile, held))
      const setting = files.find(name)
      if (!setting) return refuseHeld(name)
      setting.read?.() // a file that cannot be read, or a project that is not there, is an error here and not a value
      return sayWhole(sayFileSetting(setting))
    },

    'settings.set': async ({ name, value, profile: asked }) => {
      const { profile, files } = open(asked)
      if (isPageSetting(name)) return setPageSetting(profile, name, value)
      const setting = HELD_SETTINGS_BLOCK.some(one => one.name === name) ? null : files.find(name)
      return setting ? setFileSetting(profile, setting, value) : refuseHeld(name)
    },
  }
}
