import { cleanTranscript } from '@/services/lego_blocks/units/transcriptCleanerBlock'
import { getVaultFS, type VaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { replaceMadeFileBlock } from '@/services/lego_blocks/integrations/replaceMadeFileBlock'
import type { CleanResult, TranscriptOptions } from '@/services/lego_blocks/units/typesBlock'

/** Only words under a time are kept, so a text without one came out empty, and was saved so. */
function cleaned(...given: Parameters<typeof cleanTranscript>): string {
  const text = cleanTranscript(...given)
  if (!text.trim() && given[0].trim()) throw new Error('No line of this transcript begins with a time, like "0:15" or "(15s):", so nothing of it would be left.')
  return text
}

/** Preview runs locally — pure text transform, no backend needed. */
export function previewTranscript(
  inputText: string,
  headingsText: string,
  options: TranscriptOptions,
): CleanResult {
  try {
    const preview = cleaned(inputText, headingsText, options)
    return { success: true, output_path: null, preview, message: 'OK' }
  } catch (err) {
    return {
      success: false,
      output_path: null,
      preview: '',
      message: err instanceof Error ? err.message : 'Unknown error',
    }
  }
}

/** Clean and save using VaultFS — no backend needed. */
export async function cleanAndSave(params: {
  input_text: string
  headings_text: string
  output_folder: string
  output_name: string
  base_folder?: string | null
  options: TranscriptOptions
  fs?: VaultFS
}): Promise<CleanResult> {
  const text = cleaned(params.input_text, params.headings_text, params.options)

  const fs = params.fs ?? getVaultFS()
  const basePath = params.base_folder
    ? `${params.base_folder}/${params.output_folder}`
    : params.output_folder

  await fs.mkdir(basePath)
  const outputPath = `${basePath}/${params.output_name}.md`
  await replaceMadeFileBlock(fs, outputPath, text)

  return {
    success: true,
    output_path: outputPath,
    preview: text.slice(0, 2000) + (text.length > 2000 ? '...' : ''),
    message: 'Transcript cleaned and saved',
  }
}
