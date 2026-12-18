// The `drawing.*` capabilities: what goes in and out, and the port the command
// line plugs its tools into. The tools need a disk, npm and a Chrome, so only
// `thinkspc` has them (scripts/agent/capabilityRunner.ts registers
// integrations/drawingToolsBlock.ts). In the app, and so for an extension, the
// port is empty and the call is refused.

export type DrawingNewInput = { name: string; to?: string; in?: string; title?: string; three?: string }
export type DrawingBuildInput = { name: string; to?: string; in?: string; kit?: string; again?: boolean; chrome?: string; standalone?: boolean }
export type DrawingCheckInput = { name: string; in?: string; size?: string; steps?: string; press?: string; themes?: string; cover?: string; out?: string; chrome?: string; quick?: boolean }
/** `report` is what a person or a model reads; the command prints it as it is. */
export interface DrawingToolResult { report: string; path: string }

export interface DrawingCapabilityInputs { 'drawing.new': DrawingNewInput; 'drawing.build': DrawingBuildInput; 'drawing.check': DrawingCheckInput }
export interface DrawingCapabilityOutputs { 'drawing.new': DrawingToolResult; 'drawing.build': DrawingToolResult; 'drawing.check': DrawingToolResult }
export type DrawingCapabilityName = keyof DrawingCapabilityInputs

export const DRAWING_CAPABILITIES_BLOCK: { name: DrawingCapabilityName; description: string; readOnly: boolean }[] = [
  { name: 'drawing.new', description: 'Start a 3D drawing: a nearly blank page with the latest three.js. Read `skill.get --name drawings` first.', readOnly: false },
  { name: 'drawing.check', description: 'Look at a drawing (or any HTML page or address): a picture of every step in light and dark, one contact sheet, and what went wrong.', readOnly: true },
  { name: 'drawing.build', description: 'Pack a drawing, its three.js, kit and data into one HTML file that opens offline.', readOnly: false },
]

export interface DrawingToolsBlock {
  create: (input: DrawingNewInput) => Promise<DrawingToolResult>
  build: (input: DrawingBuildInput) => Promise<DrawingToolResult>
  check: (input: DrawingCheckInput) => Promise<DrawingToolResult>
}

let tools: DrawingToolsBlock | null = null
export function registerDrawingToolsBlock(t: DrawingToolsBlock | null): void { tools = t }

export function isDrawingCapabilityBlock(name: string): name is DrawingCapabilityName { return DRAWING_CAPABILITIES_BLOCK.some((c) => c.name === name) }

export async function runDrawingCapabilityBlock(name: DrawingCapabilityName, input: unknown): Promise<DrawingToolResult> {
  if (!tools) throw new Error('Drawings are made from the command line: thinkspc drawing new, check and build.')
  if (typeof (input as { name?: unknown })?.name !== 'string' || !(input as { name: string }).name.trim()) throw new Error('Missing required field: name')
  if (name === 'drawing.new') return tools.create(input as DrawingNewInput)
  if (name === 'drawing.build') return tools.build(input as DrawingBuildInput)
  return tools.check(input as DrawingCheckInput)
}
