// The `skill.*` capabilities: the jobs the app hands to a coding agent.

import { assertNonEmptyString, type CapabilityAreaBlock } from '@/services/lego_blocks/units/capabilityAreaBlock'
import type { SkillCheckBlock, SkillContractBlock } from '@/services/lego_blocks/units/skillContractBlock'
import { getSkillFileOrch, getSkillOrch, listSkillsOrch, requireValidSkillOrch } from './skillOrch'

export interface SkillCapabilityInputs {
  'skill.list': Record<string, never>
  'skill.get': {
    name: string
  }
  'skill.file': {
    name: string
    path: string
  }
  'skill.validate': {
    name: string
    /** Vault-relative folder to check instead of the skill's own */
    folder?: string
  }
}

export interface SkillCapabilityOutputs {
  'skill.list': {
    skills: Array<{ name: string; title: string; summary: string; version: number; folder: string }>
  }
  'skill.get': {
    name: string
    title: string
    version: number
    folder: string
    instructions: string
    files: string[]
    contract: SkillContractBlock
  }
  'skill.file': {
    path: string
    content: string
  }
  'skill.validate': {
    name: string
    folder: string
    version: number
    ok: boolean
    checks: SkillCheckBlock[]
  }
}

export const SKILL_CAPABILITIES: CapabilityAreaBlock<SkillCapabilityInputs, SkillCapabilityOutputs> = {
  'skill.list': {
    description: 'List the jobs Thinking Space hands to your coding agent (skills): what each one is about and which folder it covers.',
    readOnly: true,
    run: async () => {
      return { skills: listSkillsOrch() }
    },
  },
  'skill.get': {
    description: 'Read a skill: the job, where things go, the exact format, the steps, and its reference files. Start here.',
    readOnly: true,
    flags: [{ flag: 'name', required: true, note: 'as skill.list gives it' }],
    examples: ['thinkspc skill.get --name drawings'],
    run: async input => {
      assertNonEmptyString(input.name, 'name')
      return getSkillOrch(input.name)
    },
  },
  'skill.file': {
    description: "Print one of a skill's reference files (e.g. a parser to run or adapt).",
    readOnly: true,
    flags: [{ flag: 'name', required: true, note: 'as skill.list gives it' }, { flag: 'path', required: true, note: 'as skill.get lists it' }],
    run: async input => {
      assertNonEmptyString(input.name, 'name')
      assertNonEmptyString(input.path, 'path')
      return getSkillFileOrch(input.name, input.path)
    },
  },
  'skill.validate': {
    description: "Check a skill's folder against its contract. Fails until the folder is right; run it before calling the job done.",
    readOnly: true,
    flags: [{ flag: 'name', required: true, note: 'as skill.list gives it' }, { flag: 'folder', required: false, note: "a folder in the vault to check instead of the skill's own" }],
    examples: ['thinkspc skill.validate --name drawings'],
    run: async input => {
      assertNonEmptyString(input.name, 'name')
      return await requireValidSkillOrch(input.name, input.folder)
    },
  },
}
