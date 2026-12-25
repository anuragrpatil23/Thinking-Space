// The `tools.*` capabilities: listing the vault, and the Excalidraw and transcript tools.

import { assertNonEmptyString, type CapabilityAreaBlock } from '@/services/lego_blocks/units/capabilityAreaBlock'
import type { ExcalidrawHighlightsExtractBlock } from '@/services/lego_blocks/units/excalidrawHighlightExtractBlock'
import type { CleanResult, FormatOptions, FormatPreviewData, FormatResult, TranscriptOptions } from '@/services/lego_blocks/units/typesBlock'
import { extractExcalidrawHighlights } from './excalidrawHighlightsOrch'
import { listFiles, listFolders, listPdfFiles } from './fileSystemOrch'
import { formatAndSave, previewFormat } from './formatExcalidrawOrch'
import { cleanAndSave, previewTranscript } from './transcriptCleanerOrch'

export interface ToolCapabilityInputs {
  'tools.files.list_markdown': {
    limit?: number
  }
  'tools.files.list_pdf': {
    limit?: number
  }
  'tools.folders.list': {
    limit?: number
  }
  'tools.excalidraw.preview': {
    inputPath: string
    options?: FormatOptions
  }
  'tools.excalidraw.format': {
    inputPath: string
    options?: FormatOptions
  }
  'tools.excalidraw.highlights': {
    inputPath: string
  }
  'tools.transcript.preview': {
    inputText: string
    headingsText?: string
    options?: TranscriptOptions
  }
  'tools.transcript.clean_save': {
    input_text: string
    headings_text?: string
    output_folder: string
    output_name: string
    base_folder?: string | null
    options?: TranscriptOptions
  }
}

export interface ToolCapabilityOutputs {
  'tools.files.list_markdown': {
    files: string[]
    /** How many there are, of which these are the first. */
    found: number
  }
  'tools.files.list_pdf': {
    files: string[]
    /** How many there are, of which these are the first. */
    found: number
  }
  'tools.folders.list': {
    folders: string[]
    found: number
  }
  'tools.excalidraw.preview': {
    preview: FormatPreviewData
  }
  'tools.excalidraw.format': {
    result: FormatResult
  }
  'tools.excalidraw.highlights': {
    result: ExcalidrawHighlightsExtractBlock & { inputPath: string }
  }
  'tools.transcript.preview': {
    result: CleanResult
  }
  'tools.transcript.clean_save': {
    result: CleanResult
  }
}

/** As the page these came from had them ticked; the command line has no flags for them. */
const FORMAT_DEFAULTS: FormatOptions = { normalize_book: true, strip_fences: true, split_long_paragraphs: false, join_lines: true }
const TRANSCRIPT_DEFAULTS: TranscriptOptions = { heading_level: 2 }

export const TOOL_CAPABILITIES: CapabilityAreaBlock<ToolCapabilityInputs, ToolCapabilityOutputs> = {
  'tools.files.list_markdown': {
    description: 'List markdown files in the vault.',
    readOnly: true,
    flags: [{ flag: 'limit', required: false, note: 'all when left out' }],
    examples: [
      'thinkspc tools.files.list_markdown',
      'thinkspc tools.files.list_markdown --limit 50',
    ],
    run: async input => {
      const files = await listFiles(Infinity)
      return { files: files.slice(0, input.limit), found: files.length }
    },
  },
  'tools.files.list_pdf': {
    description: 'List PDF files in the vault.',
    readOnly: true,
    flags: [{ flag: 'limit', required: false, note: 'all when left out' }],
    examples: [
      'thinkspc tools.files.list_pdf',
    ],
    run: async input => {
      const files = await listPdfFiles(Infinity)
      return { files: files.slice(0, input.limit), found: files.length }
    },
  },
  'tools.folders.list': {
    description: 'List folder paths in the vault.',
    readOnly: true,
    flags: [{ flag: 'limit', required: false, note: 'all when left out' }],
    examples: [
      'thinkspc tools.folders.list',
      'thinkspc tools.folders.list --limit 20',
    ],
    run: async input => {
      const folders = await listFolders(Infinity)
      return { folders: folders.slice(0, input.limit), found: folders.length }
    },
  },
  'tools.excalidraw.preview': {
    description: 'Preview markdown formatting for Excalidraw import.',
    readOnly: true,
    flags: [{ flag: 'inputPath', required: true }],
    examples: [
      'thinkspc tools.excalidraw.preview --inputPath "notes/diagram.md"',
    ],
    run: async input => {
      assertNonEmptyString(input.inputPath, 'inputPath')
      const preview = await previewFormat(input.inputPath, input.options ?? FORMAT_DEFAULTS)
      return { preview }
    },
  },
  'tools.excalidraw.format': {
    description: 'Format markdown for Excalidraw and persist output file.',
    readOnly: false,
    flags: [{ flag: 'inputPath', required: true }],
    examples: [
      'thinkspc tools.excalidraw.format --inputPath "notes/diagram.md"',
    ],
    touched: ({ result }) => result.output_path ? [result.output_path] : [],
    run: async input => {
      assertNonEmptyString(input.inputPath, 'inputPath')
      const result = await formatAndSave(input.inputPath, input.options ?? FORMAT_DEFAULTS)
      return { result }
    },
  },
  'tools.excalidraw.highlights': {
    description: 'Extract highlighted text from an Excalidraw mindmap, grouped by tree node and color.',
    readOnly: true,
    flags: [{ flag: 'inputPath', required: true }],
    examples: [
      'thinkspc tools.excalidraw.highlights --inputPath "notes/book (formatted for excalidraw) (mindmap full text).excalidraw.md"',
    ],
    run: async (input, fs) => {
      assertNonEmptyString(input.inputPath, 'inputPath')
      const result = await extractExcalidrawHighlights(input.inputPath, fs)
      return { result }
    },
  },
  'tools.transcript.preview': {
    description: 'Preview transcript cleanup output.',
    readOnly: true,
    flags: [
      { flag: 'inputText', required: true },
      { flag: 'headingsText', required: false },
    ],
    examples: [
      'thinkspc tools.transcript.preview --inputText "Speaker 1: Hello..."',
    ],
    run: async input => {
      assertNonEmptyString(input.inputText, 'inputText')
      const result = previewTranscript(input.inputText, input.headingsText ?? '', input.options ?? TRANSCRIPT_DEFAULTS)
      return { result }
    },
  },
  'tools.transcript.clean_save': {
    description: 'Clean a transcript and save markdown output.',
    readOnly: false,
    flags: [
      { flag: 'input_text', required: true },
      { flag: 'output_folder', required: true },
      { flag: 'output_name', required: true },
      { flag: 'headings_text', required: false },
      { flag: 'base_folder', required: false },
    ],
    examples: [
      'thinkspc tools.transcript.clean_save --input_text "Speaker 1: Hello..." --output_folder "transcripts" --output_name "meeting-notes"',
    ],
    touched: ({ result }) => result.output_path ? [result.output_path] : [],
    run: async (input, fs) => {
      assertNonEmptyString(input.input_text, 'input_text')
      assertNonEmptyString(input.output_folder, 'output_folder')
      assertNonEmptyString(input.output_name, 'output_name')
      const result = await cleanAndSave({ ...input, headings_text: input.headings_text ?? '', options: input.options ?? TRANSCRIPT_DEFAULTS, fs })
      return { result }
    },
  },
}
