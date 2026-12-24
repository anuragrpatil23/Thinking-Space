import type { VaultFS } from '@/services/lego_blocks/integrations/fsBlock'

// What one capability is, whole: what the lists say about it and how it is
// carried out. An area (`…CapabilitiesOrch.ts`) holds its capabilities in this
// form and `capabilityRegistryOrch.ts` joins the areas, so nothing about a
// capability is said in a second place that could disagree with the first.

export interface CapabilityActor {
  kind: 'human' | 'agent' | 'system'
  id?: string
}

/** One `--flag`, as `thinkspc <name> --help` lists it. */
export interface CapabilityFlagBlock { flag: string; required: boolean; note?: string }

export interface CapabilityEntryBlock<Input, Output> {
  description: string
  /** False for whatever writes: policy asks this, and a dry run then never reaches `run`. */
  readOnly: boolean
  /** It removes something; the policy can refuse that to agents separately. */
  destructive?: true
  /** What the app shows while it runs. */
  label?: string
  /** What `thinkspc <name> --help` says it takes, and shows as examples. */
  flags?: CapabilityFlagBlock[]
  examples?: string[]
  run: (input: Input, fs?: VaultFS) => Promise<Output>
  /** What a dry run answers. A write without one refuses a dry run. */
  preview?: (input: Input) => Promise<Output>
  /** The files it touched, for the audit log. */
  touched?: (output: Output) => string[]
}

export type CapabilityAreaBlock<Inputs, Outputs extends Record<keyof Inputs, unknown>> = {
  [Name in keyof Inputs]: CapabilityEntryBlock<Inputs[Name], Outputs[Name]>
}

export function assertNonEmptyString(value: string | undefined, field: string): void {
  if (!value || !value.trim()) {
    throw new Error(`Missing required field: ${field}`)
  }
}

export const touchedNodeBlock = ({ node }: { node?: { filePath?: string } }): string[] => node?.filePath ? [node.filePath] : []
