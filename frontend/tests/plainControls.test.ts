import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

// No field is the browser's own (docs/contracts/UI-STYLES.md, "Fields, focus
// and pressed"). Every <input>, <textarea> and <select> a person sees is one of
// the shared controls in units/ui/ControlsBlock.tsx (InputBlock, TextAreaBlock,
// NativeSelectBlock, PasswordInputBlock) or a FieldsBlock field built on them,
// so each draws the same frame, focus, 16px text on a phone and drawn checkbox.
// A plain one, written by hand, is how the near-black ring, the iOS zoom and
// the browser's checkbox kept coming back.
//
// The private folder is checked when this checkout has it.

const ROOT = join(__dirname, '..')
const TAGS = new Set(['input', 'textarea', 'select'])

/** Where the shared controls themselves live: the only place a plain one is written. */
const SHARED = 'src/components/lego_blocks/units/ui/'
const PRIVATE = 'src/personal_extension/thinkingspace-personal'

/** A plain control a person never sees as a field. */
const INVISIBLE_TYPES = new Set(['file', 'hidden'])

/**
 * Files whose call sites another worker is moving, each with why. Shrinks to
 * nothing: delete a line when its file is moved.
 */
const MOVING: Record<string, string> = {
  'src/components/lego_blocks/integrations/AiActivityProjectMappingSettingsBlock.tsx': 'Settings screens, being rebuilt by the settings worker (2026-12-22)',
  'src/components/lego_blocks/integrations/AiActivityRangeSummaryProviderSettingsBlock.tsx': 'Settings screens, being rebuilt by the settings worker (2026-12-22)',
  'src/components/lego_blocks/integrations/AiActivityWorkMixSettingsBlock.tsx': 'Settings screens, being rebuilt by the settings worker (2026-12-22)',
  'src/components/lego_blocks/integrations/GithubReposSettingsBlock.tsx': 'Settings screens, being rebuilt by the settings worker (2026-12-22)',
  'src/components/lego_blocks/integrations/ProjectsSettingsBlock.tsx': 'Settings screens, being rebuilt by the settings worker (2026-12-22)',
  'src/components/lego_blocks/integrations/SettingsExplorerSectionBlock.tsx': 'Settings screens, being rebuilt by the settings worker (2026-12-22)',
  'src/components/lego_blocks/integrations/SettingsGoogleDocsSectionBlock.tsx': 'Settings screens, being rebuilt by the settings worker (2026-12-22)',
  'src/components/lego_blocks/integrations/SettingsMoonSceneSectionBlock.tsx': 'Settings screens, being rebuilt by the settings worker (2026-12-22)',
  'src/components/lego_blocks/integrations/SettingsRssSectionBlock.tsx': 'Settings screens, being rebuilt by the settings worker (2026-12-22)',
  'src/components/lego_blocks/integrations/SettingsSchedulerSectionBlock.tsx': 'Settings screens, being rebuilt by the settings worker (2026-12-22)',
  'src/components/lego_blocks/integrations/SettingsThemeSectionBlock.tsx': 'Settings screens, being rebuilt by the settings worker (2026-12-22)',
  'src/components/lego_blocks/integrations/SettingsWebSectionBlock.tsx': 'Settings screens, being rebuilt by the settings worker (2026-12-22)',
  'src/components/orchestrators/AiSettingsOrch.tsx': 'Settings screens, being rebuilt by the settings worker (2026-12-22)',
  'src/personal_extension/thinkingspace-personal/siResearchSettings.tsx': 'Settings screens, being rebuilt by the settings worker (2026-12-22)',
  'src/components/lego_blocks/integrations/RssDayListBlock.tsx': 'the Feed, being reworked by the feed worker (2026-12-22)',
  'src/personal_extension/thinkingspace-personal/components/lego_blocks/integrations/FeedDropsViewBlock.tsx': 'the Feed, being reworked by the feed worker (2026-12-22)',
}

function tsxFiles(dir: string): string[] {
  if (!existsSync(join(ROOT, dir))) return []
  return readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap(entry => {
    const rel = `${dir}/${entry.name}`
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) return []
    if (entry.isDirectory()) return tsxFiles(rel)
    return entry.name.endsWith('.tsx') ? [rel] : []
  })
}

function typeOf(node: ts.JsxOpeningElement | ts.JsxSelfClosingElement): string | null {
  for (const attribute of node.attributes.properties) {
    if (!ts.isJsxAttribute(attribute) || attribute.name.getText() !== 'type') continue
    const value = attribute.initializer
    if (value && ts.isStringLiteral(value)) return value.text
  }
  return null
}

/** `file:line <tag>` for each plain control in a file. */
function plainControls(rel: string): string[] {
  const text = readFileSync(join(ROOT, rel), 'utf8')
  if (!/<(input|textarea|select)\b/.test(text)) return []
  const source = ts.createSourceFile(rel, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const found: string[] = []
  const visit = (node: ts.Node) => {
    if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && TAGS.has(node.tagName.getText(source))) {
      const type = typeOf(node)
      if (!(node.tagName.getText(source) === 'input' && type && INVISIBLE_TYPES.has(type))) {
        found.push(`${rel}:${source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1} <${node.tagName.getText(source)}${type ? ` type="${type}"` : ''}>`)
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return found
}

describe('plain fields', () => {
  const files = tsxFiles('src').filter(rel => !rel.startsWith(SHARED))

  it('are only written inside the shared controls', () => {
    const plain = files.filter(rel => !(rel in MOVING)).flatMap(plainControls)
    expect(plain, 'Use InputBlock, TextAreaBlock, NativeSelectBlock or PasswordInputBlock from the kit (units/ui/ControlsBlock.tsx), or a FieldsBlock field').toEqual([])
  })

  it('names no file in the moving list that has none left, or that is gone', () => {
    const stale = Object.keys(MOVING)
      .filter(rel => !rel.startsWith(PRIVATE) || existsSync(join(ROOT, PRIVATE)))
      .filter(rel => !existsSync(join(ROOT, rel)) || plainControls(rel).length === 0)
    expect(stale).toEqual([])
  })
})
