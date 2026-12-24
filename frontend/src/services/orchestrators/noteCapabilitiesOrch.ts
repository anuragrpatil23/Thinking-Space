// The capabilities that read and write notes, and those that keep AI Synthesis notes.

import { assertNonEmptyString, type CapabilityAreaBlock } from '@/services/lego_blocks/units/capabilityAreaBlock'
import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import {
  createAiSynthesisNoteBlock,
  getImpactedAiSynthesisNotesBlock,
  listDomainAiSynthesisHealthBlock,
  patchNoteFrontmatterBlock,
  readNoteBlock,
  resolveAiSynthesisPathBlock,
  updateAiSynthesisCompileStateBlock,
  writeNoteBlock,
} from '@/services/lego_blocks/integrations/aiSynthesisInfraBlock'

export interface NoteCapabilityInputs {
  'read_note': {
    path: string
  }
  'write_note': {
    path: string
    frontmatter?: Record<string, unknown>
    body?: string
    overwrite?: boolean
  }
  'patch_note_frontmatter': {
    path: string
    set?: Record<string, unknown>
    append_unique?: Record<string, unknown>
  }
  'resolve_ai_synthesis_path': {
    domain_root: string
    layer?: 'reference' | 'experiential' | 'operational' | 'integrated'
    synthesis_type: string
    source_title?: string
    concept_root?: string
    concept_subpath?: string[]
    slug: string
  }
  'create_ai_synthesis_note': {
    domain_root: string
    layer: 'reference' | 'experiential' | 'operational' | 'integrated'
    synthesis_type: string
    title?: string
    slug?: string
    source_title?: string
    concept_root?: string
    concept_subpath?: string[]
    derived_from: string[]
    if_exists?: 'error' | 'return_existing' | 'overwrite'
  }
  'get_impacted_ai_synthesis_notes': {
    changed_paths: string[]
  }
  'update_ai_synthesis_compile_state': {
    path: string
    last_compiled_at?: string
    compile_status: string
  }
  'list_domain_ai_synthesis_health': {
    domain_root: string
  }
}

export interface NoteCapabilityOutputs {
  'read_note': {
    path: string
    exists: boolean
    frontmatter: Record<string, unknown>
    body: string
    raw: string
  }
  'write_note': {
    path: string
    written: true
    created: boolean
    frontmatter: Record<string, unknown>
    body: string
  }
  'patch_note_frontmatter': {
    path: string
    patched: true
    frontmatter: Record<string, unknown>
  }
  'resolve_ai_synthesis_path': {
    path: string
    domain_root: string
    domain: string
  }
  'create_ai_synthesis_note': {
    created: boolean
    path: string
    frontmatter: Record<string, unknown>
    body: string
  }
  'get_impacted_ai_synthesis_notes': {
    domain_root: string
    likely_impacted: string[]
    missing_candidates: string[]
  }
  'update_ai_synthesis_compile_state': {
    path: string
    updated: true
    frontmatter: Record<string, unknown>
  }
  'list_domain_ai_synthesis_health': {
    domain_root: string
    missing_canonical_pages: string[]
    stale_pages: string[]
    missing_required_metadata: Array<{ path: string; missing_fields: string[] }>
    unanswered_questions: string[]
    orphan_outputs: string[]
  }
}

export const NOTE_CAPABILITIES: CapabilityAreaBlock<NoteCapabilityInputs, NoteCapabilityOutputs> = {
  'read_note': {
    description: 'Read a markdown note as structured frontmatter plus body.',
    readOnly: true,
    label: 'Reading note…',
    flags: [{ flag: 'path', required: true }],
    examples: [
      'thinkspc read_note --path "areas/Health/thoughts/2025-12-19.md"',
    ],
    run: async (input, fs) => {
      assertNonEmptyString(input.path, 'path')
      return await readNoteBlock(fs ?? getVaultFS(), input.path)
    },
  },
  'write_note': {
    description: 'Write a markdown note with optional frontmatter and safe overwrite control.',
    readOnly: false,
    label: 'Writing note…',
    flags: [
      { flag: 'path', required: true },
      { flag: 'frontmatter', required: false, note: 'JSON object' },
      { flag: 'body', required: false, note: 'or use --body-file' },
      { flag: 'overwrite', required: false, note: 'boolean flag' },
    ],
    examples: [
      'thinkspc write_note --path "areas/Health/AI Synthesis/Outputs/Answers/what-are-habits.md" --frontmatter \'{"title":"Answer - What Are Habits?"}\' --body-file ./answer.md',
    ],
    touched: ({ path }) => path ? [path] : [],
    run: async (input, fs) => {
      assertNonEmptyString(input.path, 'path')
      return await writeNoteBlock(fs ?? getVaultFS(), input)
    },
  },
  'patch_note_frontmatter': {
    description: 'Patch selected frontmatter fields without rewriting the note body manually.',
    readOnly: false,
    label: 'Updating note…',
    flags: [
      { flag: 'path', required: true },
      { flag: 'set', required: false, note: 'JSON object' },
      { flag: 'append_unique', required: false, note: 'JSON object of array fields' },
    ],
    examples: [
      'thinkspc patch_note_frontmatter --path "areas/Health/thoughts/2025-12-19.md" --set \'{"related_concepts":["understanding-hunger"]}\' --append_unique \'{"tags":["brain"]}\'',
    ],
    touched: ({ path }) => path ? [path] : [],
    run: async (input, fs) => {
      assertNonEmptyString(input.path, 'path')
      return await patchNoteFrontmatterBlock(fs ?? getVaultFS(), input)
    },
  },
  'resolve_ai_synthesis_path': {
    description: 'Resolve the canonical destination path for an AI Synthesis note.',
    readOnly: true,
    flags: [
      { flag: 'domain_root', required: true },
      { flag: 'layer', required: false, note: 'reference, experiential, operational, integrated' },
      { flag: 'synthesis_type', required: true },
      { flag: 'source_title', required: false, note: 'for source-shaped source summaries' },
      { flag: 'concept_root', required: false, note: 'for concept-root grouping' },
      { flag: 'concept_subpath', required: false, note: 'comma-separated conceptual subfolders' },
      { flag: 'slug', required: true },
    ],
    examples: [
      'thinkspc resolve_ai_synthesis_path --domain_root "areas/Health" --layer reference --synthesis_type concept --slug what-are-habits',
      'thinkspc resolve_ai_synthesis_path --domain_root "areas/Health" --layer reference --synthesis_type source_summary --source_title "The Science of Making and Breaking Habits - Huberman" --slug limbic-friction',
    ],
    touched: ({ path }) => path ? [path] : [],
    run: async (input, fs) => {
      assertNonEmptyString(input.domain_root, 'domain_root')
      assertNonEmptyString(input.synthesis_type, 'synthesis_type')
      assertNonEmptyString(input.slug, 'slug')
      return await resolveAiSynthesisPathBlock(fs ?? getVaultFS(), input)
    },
  },
  'create_ai_synthesis_note': {
    description: 'Create an AI Synthesis scaffold note with mechanical metadata and template body.',
    readOnly: false,
    flags: [
      { flag: 'domain_root', required: true },
      { flag: 'layer', required: true, note: 'reference, experiential, operational, integrated' },
      { flag: 'synthesis_type', required: true },
      { flag: 'title', required: false },
      { flag: 'slug', required: false },
      { flag: 'source_title', required: false, note: 'for source-shaped source summaries' },
      { flag: 'concept_root', required: false, note: 'for concept-root grouping' },
      { flag: 'concept_subpath', required: false, note: 'comma-separated conceptual subfolders' },
      { flag: 'derived_from', required: true, note: 'comma-separated paths' },
      { flag: 'if_exists', required: false, note: 'error, return_existing, overwrite' },
    ],
    examples: [
      'thinkspc create_ai_synthesis_note --domain_root "areas/Health" --layer reference --synthesis_type concept --title "Concept - What Are Habits?" --slug what-are-habits --derived_from "areas/Health/AI Synthesis/Reference/Sources/science-of-making-and-breaking-habits.md"',
      'thinkspc create_ai_synthesis_note --domain_root "areas/Health" --layer reference --synthesis_type concept --concept_root "Habits" --concept_subpath "Formation" --title "Concept - What Are Habits?" --slug what-are-habits --derived_from "areas/Health/AI Synthesis/Reference/Sources/The Science of Making and Breaking Habits - Huberman/what-are-habits.md"',
    ],
    touched: ({ path }) => path ? [path] : [],
    run: async (input, fs) => {
      assertNonEmptyString(input.domain_root, 'domain_root')
      assertNonEmptyString(input.layer, 'layer')
      assertNonEmptyString(input.synthesis_type, 'synthesis_type')
      if (!Array.isArray(input.derived_from) || input.derived_from.length === 0) {
        throw new Error('derived_from must contain at least one path')
      }
      return await createAiSynthesisNoteBlock(fs ?? getVaultFS(), input)
    },
  },
  'get_impacted_ai_synthesis_notes': {
    description: 'Return likely impacted AI Synthesis notes and missing canonical pages for changed notes.',
    readOnly: true,
    flags: [
      { flag: 'changed_paths', required: true, note: 'comma-separated paths' },
    ],
    examples: [
      'thinkspc get_impacted_ai_synthesis_notes --changed_paths "areas/Health/thoughts/2025-12-19.md"',
    ],
    run: async (input, fs) => {
      if (!Array.isArray(input.changed_paths) || input.changed_paths.length === 0) {
        throw new Error('changed_paths must contain at least one path')
      }
      return await getImpactedAiSynthesisNotesBlock(fs ?? getVaultFS(), input)
    },
  },
  'update_ai_synthesis_compile_state': {
    description: 'Update AI Synthesis compile timestamps and compile_status metadata.',
    readOnly: false,
    flags: [
      { flag: 'path', required: true },
      { flag: 'last_compiled_at', required: false, note: 'ISO-8601; defaults to now' },
      { flag: 'compile_status', required: true },
    ],
    examples: [
      'thinkspc update_ai_synthesis_compile_state --path "areas/Health/AI Synthesis/Reference/Concepts/what-are-habits.md" --compile_status draft',
    ],
    touched: ({ path }) => path ? [path] : [],
    run: async (input, fs) => {
      assertNonEmptyString(input.path, 'path')
      assertNonEmptyString(input.compile_status, 'compile_status')
      return await updateAiSynthesisCompileStateBlock(fs ?? getVaultFS(), input)
    },
  },
  'list_domain_ai_synthesis_health': {
    description: 'Scan a domain AI Synthesis area for missing, stale, or inconsistent notes.',
    readOnly: true,
    flags: [
      { flag: 'domain_root', required: true },
    ],
    examples: [
      'thinkspc list_domain_ai_synthesis_health --domain_root "areas/Health"',
    ],
    run: async (input, fs) => {
      assertNonEmptyString(input.domain_root, 'domain_root')
      return await listDomainAiSynthesisHealthBlock(fs ?? getVaultFS(), input)
    },
  },
}
