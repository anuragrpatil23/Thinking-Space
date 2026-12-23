// What a page may ask to be started, and the names that follow from it. Apart
// from claudeSessionStartBlock.ts because pages load it too, and that one reads the disk.

/** What a page asks for. `topic` for a coordinator is what to take on first; `share` is a part of the week's usage, in percent. */
export type ClaudeSessionStartInputBlock =
  | { kind: 'coordinate'; project: string; topic?: number; share?: number }
  | { kind: 'topic'; project: string; topic: number };

export const threadsProjectSlugBlock = (title: string): string => title.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
/** The name a project's coordinator goes by; how a page knows it among the open sessions. */
export const coordinatorNameBlock = (project: string): string => `${threadsProjectSlugBlock(project)}-coordinator`;
/** The name of a session started for one topic: how a page knows it before it has said that it is on it. */
export const topicSessionNameBlock = (project: string, topic: number): string => `w-${threadsProjectSlugBlock(project)}-${topic}`;

export const THREADS_GUIDE_WORDS_BLOCK = 'First run `thinkspc skill get --name threads` and follow it.';
/** What a project's coordinator is told: the first message of a new one, or what the person pastes to a session that is open. */
export function coordinateWordsBlock({ project, name = coordinatorNameBlock(project), topic, share }: { project: string; name?: string; topic?: number; share?: number }): string {
  const next = share !== undefined ? `Then work through its #ideas with at most ${share}% of this week's usage, as "Working through ideas" says.`
    : topic !== undefined ? `Then take on topic ${topic}.`
      : 'Then tell me where the project stands and what you would take on first.';
  return `You are the coordinator of the project ${project} in Threads. ${THREADS_GUIDE_WORDS_BLOCK} The part for you is "Coordinating a project". Your name there is ${name}. ${next}`;
}
