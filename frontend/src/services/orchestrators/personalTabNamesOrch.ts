import { writeKeepingUnknownBlock } from '@/services/lego_blocks/integrations/writeKeepingUnknownBlock'
import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { cleanPersonalTabNameBlock, registerPersonalTabNamesBlock, type PersonalTabNameBlock } from '@/services/lego_blocks/units/personalTabNamesBlock'

// What the person called their tabs, kept in the vault so every device has it: one small file a tab,
// `.thinking-space/preferences/personal-tabs/<id>.json`. Not in `ui.json`: an app from before
// 2026-12-22 on another device writes that file whole and drops what it does not know.

const PREFERENCES = '.thinking-space/preferences'
const FOLDER = `${PREFERENCES}/personal-tabs`
const fileOf = (id: string) => `${FOLDER}/${id}.json`

interface NamedTab {
  id: string
  /** The names its label and icon text had in `ui.json`, when they were kept there. */
  formerNameSettings?: { label: string; iconText: string }
}

async function readJson(path: string): Promise<Record<string, unknown> | null> {
  try {
    const parsed = JSON.parse(await getVaultFS().read(path)) as unknown
    return parsed && typeof parsed === 'object' ? parsed as Record<string, unknown> : null
  } catch {
    return null
  }
}

/** Read what each tab was called. A tab with no file of its own is asked for under its former settings. */
export async function loadPersonalTabNamesOrch(tabs: NamedTab[]): Promise<void> {
  const found = await Promise.all(tabs.map(async ({ id, formerNameSettings: former }): Promise<[string, PersonalTabNameBlock]> => {
    const own = await readJson(fileOf(id))
    if (own || !former) return [id, cleanPersonalTabNameBlock(own)]
    const before = await readJson(`${PREFERENCES}/ui.json`)
    return [id, cleanPersonalTabNameBlock({ label: before?.[former.label], iconText: before?.[former.iconText] })]
  }))
  registerPersonalTabNamesBlock(Object.fromEntries(found))
}

/** Keep a name. Empty text goes back to the tab's own, and is kept too, so a former setting does not return. */
export async function savePersonalTabNameOrch(id: string, name: PersonalTabNameBlock): Promise<void> {
  const cleaned = cleanPersonalTabNameBlock(name)
  const fs = getVaultFS()
  for (const folder of ['.thinking-space', PREFERENCES, FOLDER]) await fs.mkdir(folder).catch(() => undefined)
  await writeKeepingUnknownBlock(fs, fileOf(id), cleanPersonalTabNameBlock, cleaned)
  registerPersonalTabNamesBlock({ [id]: cleaned })
}
