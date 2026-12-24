// Every capability there is: the app's areas, one file each, the command line's
// own, and what a person's tabs bring. A new capability goes in its area's file
// and nowhere else in the app; a new area gets its three lines here.

import type { CapabilityAreaBlock, CapabilityEntryBlock } from '@/services/lego_blocks/units/capabilityAreaBlock'
import { isCommandLineCapabilityBlock, runCommandLineCapabilityBlock } from '@/services/lego_blocks/units/commandLineCapabilityBlock'
import { DRAWING_CAPABILITIES_BLOCK, type DrawingCapabilityInputs, type DrawingCapabilityOutputs } from '@/services/lego_blocks/units/drawingCapabilityBlock'
import { SESSIONS_CAPABILITIES_BLOCK, type SessionsCapabilityInputs, type SessionsCapabilityOutputs } from '@/services/lego_blocks/units/sessionsCapabilityBlock'
import { SETTINGS_CAPABILITIES_BLOCK, type SettingsCapabilityInputs, type SettingsCapabilityOutputs } from '@/services/lego_blocks/units/settingsCapabilityBlock'
import { tabCapabilitiesBlock } from '@/services/lego_blocks/units/tabCommandBlock'
import { AI_ACTIVITY_CAPABILITIES, type AiActivityCapabilityInputs, type AiActivityCapabilityOutputs } from './aiActivityCapabilitiesOrch'
import { CAPTURE_CAPABILITIES, type CaptureCapabilityInputs, type CaptureCapabilityOutputs } from './captureCapabilitiesOrch'
import { NOTE_CAPABILITIES, type NoteCapabilityInputs, type NoteCapabilityOutputs } from './noteCapabilitiesOrch'
import { ORGANIZER_CAPABILITIES, type OrganizerCapabilityInputs, type OrganizerCapabilityOutputs } from './organizerCapabilitiesOrch'
import { SKILL_CAPABILITIES, type SkillCapabilityInputs, type SkillCapabilityOutputs } from './skillCapabilitiesOrch'
import { TASK_CAPABILITIES, type TaskCapabilityInputs, type TaskCapabilityOutputs } from './taskCapabilitiesOrch'
import { TELEGRAM_CAPABILITIES, type TelegramCapabilityInputs, type TelegramCapabilityOutputs } from './telegramCapabilitiesOrch'
import { TOOL_CAPABILITIES, type ToolCapabilityInputs, type ToolCapabilityOutputs } from './toolCapabilitiesOrch'

interface AppInputs extends NoteCapabilityInputs, OrganizerCapabilityInputs, TaskCapabilityInputs, CaptureCapabilityInputs, ToolCapabilityInputs, SkillCapabilityInputs, TelegramCapabilityInputs, AiActivityCapabilityInputs {}
interface AppOutputs extends NoteCapabilityOutputs, OrganizerCapabilityOutputs, TaskCapabilityOutputs, CaptureCapabilityOutputs, ToolCapabilityOutputs, SkillCapabilityOutputs, TelegramCapabilityOutputs, AiActivityCapabilityOutputs {}

/** In the order `thinkspc list` gives them. */
const APP_CAPABILITIES: CapabilityAreaBlock<AppInputs, AppOutputs> = {
  ...NOTE_CAPABILITIES,
  ...ORGANIZER_CAPABILITIES,
  ...TASK_CAPABILITIES,
  ...CAPTURE_CAPABILITIES,
  ...TOOL_CAPABILITIES,
  ...SKILL_CAPABILITIES,
  ...TELEGRAM_CAPABILITIES,
  ...AI_ACTIVITY_CAPABILITIES,
}

export interface CapabilityInputMap extends AppInputs, DrawingCapabilityInputs, SessionsCapabilityInputs, SettingsCapabilityInputs {}
export interface CapabilityOutputMap extends AppOutputs, DrawingCapabilityOutputs, SessionsCapabilityOutputs, SettingsCapabilityOutputs {}
export type CapabilityName = keyof CapabilityInputMap

export interface CapabilityDefinition {
  name: CapabilityName
  description: string
  readOnly: boolean
}

export const CAPABILITY_REGISTRY: CapabilityDefinition[] = [
  ...DRAWING_CAPABILITIES_BLOCK,
  ...SETTINGS_CAPABILITIES_BLOCK,
  ...SESSIONS_CAPABILITIES_BLOCK,
  ...(Object.keys(APP_CAPABILITIES) as Array<keyof AppInputs>).map(name => {
    const { description, readOnly } = APP_CAPABILITIES[name]
    return { name, description, readOnly }
  }),
]

/** The app's, and those the person's own tabs bring to the command line, whose names no type here can know. */
export const listCapabilitiesOrch = (): CapabilityDefinition[] => [...CAPABILITY_REGISTRY, ...tabCapabilitiesBlock() as CapabilityDefinition[]]

/** One capability, ready to carry out; undefined for a name nobody has. */
export function getCapabilityOrch<Name extends CapabilityName>(name: Name): CapabilityEntryBlock<CapabilityInputMap[Name], CapabilityOutputMap[Name]> | undefined {
  const definition = listCapabilitiesOrch().find(capability => capability.name === name)
  if (!definition) return undefined
  if (isCommandLineCapabilityBlock(name)) {
    return { ...definition, run: input => runCommandLineCapabilityBlock(name, input) as Promise<CapabilityOutputMap[Name]> }
  }
  return APP_CAPABILITIES[name as keyof AppInputs] as unknown as CapabilityEntryBlock<CapabilityInputMap[Name], CapabilityOutputMap[Name]>
}
