import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// What floats over the page is built on the kit (docs/contracts/APPLE-HIG.md, "What floats"):
// PopoverBlock or ContextMenuBlock for what hangs on something, HoverCardBlock for a glance,
// DialogBlock, SheetFrameBlock and SidePanelBlock, or OverlaySurfaceBlock for a sheet with a
// shape of its own. A hand-made one is how menus ran past the window, opened behind their sheet
// and shared one Escape with it. This finds one by what it cannot do without: a menu surface or
// a dialog that places itself (`fixed`, or `absolute` under its button), or a full-window sheet.
//
// tests/overlays.test.tsx checks that the kit pieces themselves stay on the window.

const ROOT = join(__dirname, '..')
const PRIVATE = 'src/personal_extension/thinkingspace-personal'
const KIT = 'src/components/lego_blocks/units/ui/'

/** Hand-made ones that stay, each with why. Shrinks; a new one needs a reason the kit cannot meet. */
const ALLOWED: Record<string, string> = {
  'src/components/lego_blocks/units/PdfLinkPeekBlock.tsx': 'sized from the PDF region it shows, and measures itself',
  'src/components/lego_blocks/units/ReadingMarkActionBarBlock.tsx': 'stays clear of the marked words and the keyboard, and measures itself',
  'src/components/lego_blocks/units/ReadingMarkSelectionBarBlock.tsx': 'sits beside the selected words at the page edge, and measures itself',
  'src/components/lego_blocks/units/TranscriptViewBlock.tsx': 'hangs left of its row in the transcript, or opens inline without room',
  'src/components/lego_blocks/integrations/UniversalSearchBlock.tsx': 'the list under a search field, inside its own surface',
  'src/components/lego_blocks/integrations/RssDayListBlock.tsx': 'the Feed, being reworked by the feed worker (2026-12-22)',
  'src/components/lego_blocks/units/AiActivityTimeOfDayChartBlock.tsx': 'follows the pointer inside its chart',
  'src/components/lego_blocks/integrations/MarkdownMiniNavBlock.tsx': 'the outline beside its rail, never taller than the rail',
  'src/components/lego_blocks/integrations/AppMobileDrawerBlock.tsx': 'the navigation drawer, moved by the finger',
  'src/components/lego_blocks/integrations/AiRunsPanelBlock.tsx': 'stays mounted while closed and slides',
  'src/components/lego_blocks/integrations/DebugPanelBlock.tsx': 'stays mounted while closed and slides',
  'src/components/lego_blocks/integrations/RuntimeErrorSurfaceBlock.tsx': 'must draw when the rest of the app cannot',
  'src/components/lego_blocks/integrations/DestinationPickerSheetBlock.tsx': 'the phone sheet pushed over New Note settings',
  'src/components/lego_blocks/integrations/AssignmentQueueDockBlock.tsx': 'the queue inside owns the keyboard, Escape too',
  'src/components/lego_blocks/integrations/ExcalidrawImmersiveEditBlock.tsx': 'a whole-window editor, not something over a page',
  'src/components/lego_blocks/integrations/EpubDocumentBlock.tsx': 'the reader filling the window (focus mode)',
  'src/components/lego_blocks/integrations/PdfDocumentBlock.tsx': 'the reader filling the window (focus mode)',
  'src/components/orchestrators/CommandPaletteOrch.tsx': 'the palette, placed by the shell above the keyboard',
  'src/components/orchestrators/FreeformCanvasOrch.tsx': 'the board filling the window',
  'src/components/orchestrators/ThinkingSpaceOrch.tsx': 'the phone explorer drawer, moved by the finger',
  'src/pages/NewThought.tsx': "the phone's note menu, which holds the editor's controls while closed, and its settings sheet",
  [`${PRIVATE}/components/lego_blocks/integrations/AssignmentQueueDockBlock.tsx`]: 'the queue inside owns the keyboard, Escape too',
  [`${PRIVATE}/components/lego_blocks/units/F9AboutCompanyBlock.tsx`]: 'a picture filling the window',
}

function tsxFiles(dir: string): string[] {
  if (!existsSync(join(ROOT, dir))) return []
  return readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap(entry => {
    if (entry.name === 'node_modules' || entry.name.startsWith('.') || entry.name === 'tests') return []
    const rel = `${dir}/${entry.name}`
    return entry.isDirectory() ? tsxFiles(rel) : entry.name.endsWith('.tsx') ? [rel] : []
  })
}

const SURFACES = [
  /['"`\s]ltm-popover\b[^'"`]*\b(?:fixed|absolute)\b/, // the menu surface, placed by hand
  /['"`\s](?:fixed|absolute)\b[^'"`]*\bltm-popover\b/,
  /\bfixed inset-0\b/, // a scrim, a catcher or a sheet over the whole window
  /\babsolute\b[^'"`]*\b(?:top|bottom)-full\b[^'"`]*\bz-/, // a list dropped under its button
]

function handMade(rel: string): string[] {
  const text = readFileSync(join(ROOT, rel), 'utf8')
  const onKit = /<OverlaySurfaceBlock\b/.test(text)
  return text.split('\n').flatMap((line, index) => {
    if (/^\s*(\/\/|\*|\/\*|\{\/\*)/.test(line)) return []
    const found = SURFACES.some((surface, which) => surface.test(line) && !(which === 2 && onKit))
    return found ? [`${rel}:${index + 1}`] : []
  })
}

describe('what floats over the page', () => {
  it('is built on the kit', () => {
    const found = tsxFiles('src').filter(rel => !rel.startsWith(KIT) && !(rel in ALLOWED)).flatMap(handMade)
    expect(found, 'Use PopoverBlock, ContextMenuBlock, HoverCardBlock, DialogBlock, SidePanelBlock or OverlaySurfaceBlock (docs/personal-tabs/KIT.md)').toEqual([])
  })

  it('names no file in the list that has none left, or that is gone', () => {
    const stale = Object.keys(ALLOWED)
      .filter(rel => !rel.startsWith(PRIVATE) || existsSync(join(ROOT, PRIVATE)))
      .filter(rel => !existsSync(join(ROOT, rel)) || handMade(rel).length === 0)
    expect(stale).toEqual([])
  })
})
