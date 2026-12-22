import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// The arrow over every control; the pointing hand is a link's
// (docs/contracts/APPLE-HIG.md, "Pointer"). A Mac app shows the hand only
// where a click goes somewhere, and a button with the hand reads as a web page.
// themes/focus.css gives every control the arrow; this keeps a class or a style
// from putting the hand back. The private folder is checked when present.

const ROOT = join(__dirname, '..')
const HAND = /(?<![\w-])cursor-pointer(?![\w-])|cursor:\s*['"]pointer['"]/

/** Where the hand is right, each with why. */
const ALLOWED: Record<string, string> = {
  'src/components/lego_blocks/hooks/shared/useMarkdownViewRenderingBlock.tsx': 'a wikilink in a note is a link',
  // Call sites another worker is moving (2026-12-22); delete a line when its file is moved.
  'src/components/lego_blocks/integrations/ProjectsSettingsBlock.tsx': 'Settings, being rebuilt by the settings worker',
  'src/components/lego_blocks/integrations/SettingsExplorerSectionBlock.tsx': 'Settings, being rebuilt by the settings worker',
  'src/components/lego_blocks/integrations/AiActivityRangeSummaryProviderSettingsBlock.tsx': 'Settings, being rebuilt by the settings worker',
  'src/components/lego_blocks/integrations/AiActivityProjectMappingSettingsBlock.tsx': 'Settings, being rebuilt by the settings worker',
  'src/components/lego_blocks/integrations/RssDayListBlock.tsx': 'the Feed, being reworked by the feed worker',
}

function sources(dir: string): string[] {
  if (!existsSync(join(ROOT, dir))) return []
  return readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap(entry => {
    const rel = `${dir}/${entry.name}`
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) return []
    if (entry.isDirectory()) return sources(rel)
    return /\.(tsx|ts)$/.test(entry.name) ? [rel] : []
  })
}

describe('the pointing hand', () => {
  it('is not put on a control', () => {
    const found = sources('src')
      .filter(rel => !(rel in ALLOWED))
      .filter(rel => HAND.test(readFileSync(join(ROOT, rel), 'utf8')))
    expect(found, 'Leave the cursor alone: controls show the arrow (themes/focus.css); a link has the hand by itself').toEqual([])
  })

  it('names no allowed file that no longer has it', () => {
    expect(Object.keys(ALLOWED).filter(rel => !existsSync(join(ROOT, rel)) || !HAND.test(readFileSync(join(ROOT, rel), 'utf8')))).toEqual([])
  })
})
