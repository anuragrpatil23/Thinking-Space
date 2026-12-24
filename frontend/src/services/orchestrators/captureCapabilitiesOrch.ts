// The capabilities that put something down quickly: a thought, the day's insights, a todo.

import { assertNonEmptyString, type CapabilityAreaBlock } from '@/services/lego_blocks/units/capabilityAreaBlock'
import { logDailyInsight } from '@/services/lego_blocks/integrations/dailyInsightsBlock'
import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { createThought } from './thoughtsOrch'
import { createTodos, toggleTodo } from './todosOrch'

export interface CaptureCapabilityInputs {
  'thoughts.create': {
    folder_path: string
    filename: string
    content: string
    title: string | null
    date_header: boolean
    emotions: string[]
    /** Freeform tags, merged with the kind tag and the `emotion/*` tags the
     *  emotions list produces. Optional — everything on disk already spoke
     *  `tags`, this just lets a caller add to it directly. */
    tags?: string[]
    /** Note kind, written as a tag. Optional so existing callers (and agents)
     *  keep the historical 'thought' behaviour. */
    note_kind?: 'thought' | 'meeting' | 'none'
  }
  'daily.log_insight': {
    insights: string[]
    files_touched?: string[]
    linked_notes?: string[]
    teachers_note?: string
    conversation?: string
    date?: string
    mode?: 'append' | 'replace'
  }
  'todos.create': {
    folderPath: string
    date: string
    items: string[]
  }
  'todos.toggle': {
    filePath: string
    lineNumber: number
  }
}

export interface CaptureCapabilityOutputs {
  'thoughts.create': {
    output_path: string
  }
  'daily.log_insight': {
    output_path: string
    was_created: boolean
    insights_count: number
  }
  'todos.create': {
    output_path: string
    items_added: number
  }
  'todos.toggle': {
    toggled: true
    filePath: string
  }
}

export const CAPTURE_CAPABILITIES: CapabilityAreaBlock<CaptureCapabilityInputs, CaptureCapabilityOutputs> = {
  'thoughts.create': {
    description: 'Create a thought markdown note with YAML metadata.',
    readOnly: false,
    label: 'Saving thought…',
    touched: ({ output_path }) => output_path ? [output_path] : [],
    run: async input => {
      assertNonEmptyString(input.folder_path, 'folder_path')
      assertNonEmptyString(input.filename, 'filename')
      assertNonEmptyString(input.content, 'content')
      return await createThought(input)
    },
  },
  'daily.log_insight': {
    description: 'Upsert today’s daily insights note (record_kind: insight) with insights, files touched, linked notes, and a teacher’s note.',
    readOnly: false,
    label: 'Saving daily insights…',
    touched: ({ output_path }) => output_path ? [output_path] : [],
    run: async (input, fs) => {
      if (!Array.isArray(input.insights)) {
        throw new Error('insights must be an array of strings')
      }
      return await logDailyInsight(input, fs ?? getVaultFS())
    },
  },
  'todos.create': {
    description: 'Create or append todos into a daily todo markdown note.',
    readOnly: false,
    label: 'Saving todo…',
    touched: ({ output_path }) => output_path ? [output_path] : [],
    run: async input => {
      assertNonEmptyString(input.folderPath, 'folderPath')
      assertNonEmptyString(input.date, 'date')
      return await createTodos(input.folderPath, input.date, input.items)
    },
  },
  'todos.toggle': {
    description: 'Toggle a single todo checkbox in a file.',
    readOnly: false,
    label: 'Updating todo…',
    touched: ({ filePath }) => filePath ? [filePath] : [],
    run: async input => {
      assertNonEmptyString(input.filePath, 'filePath')
      if (!Number.isInteger(input.lineNumber) || input.lineNumber <= 0) {
        throw new Error('lineNumber must be a positive integer')
      }
      await toggleTodo(input.filePath, input.lineNumber)
      return {
        toggled: true,
        filePath: input.filePath,
      }
    },
  },
}
