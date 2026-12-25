// The capabilities that put something down quickly: a thought, the day's insights, a todo.

import { assertNonEmptyString, type CapabilityAreaBlock } from '@/services/lego_blocks/units/capabilityAreaBlock'
import { logDailyInsight } from '@/services/orchestrators/dailyInsightsOrch'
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
    /** The header of the note this one takes the place of, for what a person wrote there. */
    header_before?: string
    /** It is that very note at another place, and keeps its id and title. */
    same_note?: boolean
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
    flags: [
      { flag: 'folder_path', required: true },
      { flag: 'filename', required: true },
      { flag: 'content', required: true },
      { flag: 'title', required: false },
      { flag: 'date_header', required: false, note: 'boolean flag' },
      { flag: 'emotions', required: false, note: 'comma-separated' },
      { flag: 'tags', required: false, note: 'comma-separated' },
      { flag: 'note_kind', required: false, note: 'thought (default), meeting or none' },
    ],
    examples: [
      'thinkspc thoughts.create --folder_path "journal" --filename "reflection" --content "Today I learned..." --title "Daily reflection" --date_header --emotions "curious,focused"',
    ],
    touched: ({ output_path }) => output_path ? [output_path] : [],
    run: async input => {
      assertNonEmptyString(input.folder_path, 'folder_path')
      assertNonEmptyString(input.filename, 'filename')
      assertNonEmptyString(input.content, 'content')
      // Without its ending the file was no note: the app and every list pass it over
      return await createThought({ ...input, filename: /\.md$/i.test(input.filename) ? input.filename : `${input.filename}.md` })
    },
  },
  'daily.log_insight': {
    description: 'Upsert today’s daily insights note (record_kind: insight) with insights, files touched, linked notes, and a teacher’s note.',
    readOnly: false,
    label: 'Saving daily insights…',
    flags: [
      { flag: 'insights', required: true, note: 'newline-separated via --insights-file, or JSON array' },
      { flag: 'files_touched', required: false, note: 'comma-separated or JSON array' },
      { flag: 'linked_notes', required: false, note: 'comma-separated or JSON array' },
      { flag: 'teachers_note', required: false, note: 'prefer --teachers_note-file for long text' },
      { flag: 'conversation', required: false, note: 'verbatim transcript; prefer --conversation-file' },
      { flag: 'date', required: false, note: 'YYYY-MM-DD, defaults to today' },
      { flag: 'mode', required: false, note: 'append (default) or replace' },
    ],
    examples: [
      'thinkspc daily.log_insight --insights-file ./today-insights.txt --teachers_note-file ./teacher.md',
      'thinkspc daily.log_insight --insights \'["First insight","Second insight"]\' --files_touched "src/foo.ts,src/bar.ts"',
    ],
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
    flags: [
      { flag: 'folderPath', required: true },
      { flag: 'date', required: true, note: 'YYYY-MM-DD' },
      { flag: 'items', required: true, note: 'comma-separated' },
    ],
    examples: [
      'thinkspc todos.create --folderPath "todos" --date "2025-01-15" --items "Buy groceries,Fix bug,Review PR"',
    ],
    touched: ({ output_path }) => output_path ? [output_path] : [],
    run: async input => {
      assertNonEmptyString(input.folderPath, 'folderPath')
      assertNonEmptyString(input.date, 'date')
      if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) throw new Error(`date is written YYYY-MM-DD, not ${input.date}`)
      return await createTodos(input.folderPath, input.date, input.items)
    },
  },
  'todos.toggle': {
    description: 'Toggle a single todo checkbox in a file.',
    readOnly: false,
    label: 'Updating todo…',
    flags: [
      { flag: 'filePath', required: true },
      { flag: 'lineNumber', required: true, note: 'positive integer' },
    ],
    examples: [
      'thinkspc todos.toggle --filePath "todos/2025-01-15.md" --lineNumber 3',
    ],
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
