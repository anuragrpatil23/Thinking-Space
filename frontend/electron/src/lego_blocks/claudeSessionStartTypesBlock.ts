// What a page may ask to be started, and the names that follow from it. Apart
// from claudeSessionStartBlock.ts because pages load it too, and that one reads the disk.

/** What a page asks for. `topic` for a coordinator is what to take on first; `share` is a part of the week's usage, in percent. */
export type ClaudeSessionStartInputBlock =
  | { kind: 'coordinate'; project: string; topic?: number; share?: number }
  | { kind: 'topic'; project: string; topic: number };

export const threadsProjectSlugBlock = (title: string): string => title.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
/** The name a project's coordinator goes by; how a page knows it among the open sessions. */
export const coordinatorNameBlock = (project: string): string => `${threadsProjectSlugBlock(project)}-coordinator`;
