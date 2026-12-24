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
    options: FormatOptions
  }
  'tools.excalidraw.format': {
    inputPath: string
    options: FormatOptions
  }
  'tools.excalidraw.highlights': {
    inputPath: string
  }
  'tools.transcript.preview': {
    inputText: string
    headingsText: string
    options: TranscriptOptions
  }
  'tools.transcript.clean_save': {
    input_text: string
    headings_text: string
    output_folder: string
    output_name: string
    base_folder: string | null
    options: TranscriptOptions
  }
}

export interface ToolCapabilityOutputs {
  'tools.files.list_markdown': {
    files: string[]
  }
  'tools.files.list_pdf': {
    files: string[]
  }
  'tools.folders.list': {
    folders: string[]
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

export const TOOL_CAPABILITIES: CapabilityAreaBlock<ToolCapabilityInputs, ToolCapabilityOutputs> = {
  'tools.files.list_markdown': {
    description: 'List markdown files in the vault.',
    readOnly: true,
    run: async input => {
      const files = await listFiles(input.limit)
      return { files }
    },
  },
  'tools.files.list_pdf': {
    description: 'List PDF files in the vault.',
    readOnly: true,
    run: async input => {
      const files = await listPdfFiles(input.limit)
      return { files }
    },
  },
  'tools.folders.list': {
    description: 'List folder paths in the vault.',
    readOnly: true,
    run: async input => {
      const folders = await listFolders(input.limit)
      return { folders }
    },
  },
  'tools.excalidraw.preview': {
    description: 'Preview markdown formatting for Excalidraw import.',
    readOnly: true,
    run: async input => {
      assertNonEmptyString(input.inputPath, 'inputPath')
      const preview = await previewFormat(input.inputPath, input.options)
      return { preview }
    },
  },
  'tools.excalidraw.format': {
    description: 'Format markdown for Excalidraw and persist output file.',
    readOnly: false,
    touched: ({ result }) => result.output_path ? [result.output_path] : [],
    run: async input => {
      assertNonEmptyString(input.inputPath, 'inputPath')
      const result = await formatAndSave(input.inputPath, input.options)
      return { result }
    },
  },
  'tools.excalidraw.highlights': {
    description: 'Extract highlighted text from an Excalidraw mindmap, grouped by tree node and color.',
    readOnly: true,
    run: async (input, fs) => {
      assertNonEmptyString(input.inputPath, 'inputPath')
      const result = await extractExcalidrawHighlights(input.inputPath, fs)
      return { result }
    },
  },
  'tools.transcript.preview': {
    description: 'Preview transcript cleanup output.',
    readOnly: true,
    run: async input => {
      assertNonEmptyString(input.inputText, 'inputText')
      const result = previewTranscript(input.inputText, input.headingsText, input.options)
      return { result }
    },
  },
  'tools.transcript.clean_save': {
    description: 'Clean a transcript and save markdown output.',
    readOnly: false,
    touched: ({ result }) => result.output_path ? [result.output_path] : [],
    run: async (input, fs) => {
      assertNonEmptyString(input.input_text, 'input_text')
      assertNonEmptyString(input.output_folder, 'output_folder')
      assertNonEmptyString(input.output_name, 'output_name')
      const result = await cleanAndSave({ ...input, fs })
      return { result }
    },
  },
}
