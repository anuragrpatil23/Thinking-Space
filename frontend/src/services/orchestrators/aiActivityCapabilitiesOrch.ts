// The `ai_activity.*` capabilities: So Far's lines, and which session fed which.

import { assertNonEmptyString, type CapabilityAreaBlock } from '@/services/lego_blocks/units/capabilityAreaBlock'
import type { DensityBucket } from '@/services/lego_blocks/units/aiActivityDensityBlock'
import type { UndertakingRecord } from '@/services/lego_blocks/units/aiActivityUndertakingBlock'
import { listSectionsBlock, type SectionEntry } from '@/services/lego_blocks/integrations/aiActivityUndertakingStoreBlock'
import { listSessionProjectsBlock } from '@/services/lego_blocks/integrations/aiActivitySessionDigestStoreBlock'
import type { ProjectChainRollup } from './aiActivityChainsOrch'
import {
  getUndertakingDensityOrch,
  getUndertakingOrch,
  listChainsOrch,
  listUndertakingsOrch,
  setSessionProjectOrch,
  tagUndertakingOrch,
  updateUndertakingHeadOrch,
  type UndertakingView,
} from './aiActivityUndertakingOrch'
import { getAssignmentQueueOrch, proposeAssignmentsOrch, type AssignmentQueue } from './assignmentQueueOrch'
import { previewAssignmentRecordOrch, recordAssignmentOrch } from './assignmentRecordOrch'

export interface AiActivityCapabilityInputs {
  'ai_activity.undertakings.list': {
    projectId: string
    section?: string
  }
  'ai_activity.undertaking.get': {
    projectId: string
    key: string
  }
  'ai_activity.undertaking.density': {
    projectId: string
    key: string
    /** Number of equal-width buckets. Defaults to 10 when omitted. */
    buckets?: number
    /** Shared window bounds (`YYYY-MM-DD`) so a column of strips aligns. */
    from?: string
    to?: string
  }
  'ai_activity.undertaking.update_head': {
    projectId: string
    key: string
    text: string
  }
  'ai_activity.undertaking.tag': {
    projectId: string
    key: string
    add?: string[]
    remove?: string[]
    accept?: string[]
    reject?: string[]
    /** Add tags outside the vocabulary. Off by default — see the tag rule. */
    allowNew?: boolean
  }
  'ai_activity.assignment.record': {
    sessionId: string
    /** One or more undertaking keys — a session commonly feeds several. */
    undertakings: string[]
    /** Set when the session opened an undertaking that did not exist before. */
    newTitle?: string
    /** One-line "what came out", captured now rather than batched later. */
    head?: string
    section?: string
    /** Why none of the lines there are fits; needed with `newTitle`. */
    why?: string
    projectId?: string
  }
  'ai_activity.assignment.queue': {
    /** Omit to sweep every project that has chains, unadopted keys included. */
    projectId?: string
  }
  'ai_activity.assignment.propose': {
    proposals: Array<{
      sessionId: string
      projectId: string
      target:
        | { kind: 'existing'; key: string }
        | { kind: 'new'; title: string; section?: string; head?: string }
        | { kind: 'bucket' }
      /** 0-1. Be honest: the verdict log grades these, and an inflated score
       *  costs the band its right to auto-apply later. */
      confidence: number
      /** One line of why, checkable at a glance from the queue row. */
      rationale: string
    }>
    /** Who is proposing, so a bad batch is attributable to a pass. */
    proposedBy?: string
  }
  'ai_activity.chains.list': {
    projectId: string
    from?: string
    to?: string
    undertaking?: string
  }
  'ai_activity.session.set_project': {
    projectId: string
    sessionId: string
    toProjectId: string
  }
}

export interface AiActivityCapabilityOutputs {
  'ai_activity.undertakings.list': {
    undertakings: UndertakingView[]
    /** The project's sections, in So Far's order. */
    sections: SectionEntry[]
    /** When it has neither: the projects that have sessions, for one that was spelt another way. */
    projects?: string[]
  }
  'ai_activity.undertaking.get': {
    undertaking: UndertakingView | null
  }
  'ai_activity.undertaking.density': {
    buckets: DensityBucket[]
    firstDate: string
    lastDate: string
  }
  'ai_activity.undertaking.update_head': {
    path: string
    record: UndertakingRecord
  }
  'ai_activity.undertaking.tag': {
    path: string
    record: UndertakingRecord
    /** Tags refused for not being in the vocabulary. Empty on a clean call. */
    rejected: string[]
    /** Tags newly appended to the vocabulary because `allowNew` was set. */
    added: string[]
  }
  'ai_activity.assignment.record': {
    path: string
    /** Proposals written — one per undertaking the session fed. Under
     *  `--dryRun`, the number that *would* be written. */
    written: number
    /** Keys refused: they named no undertaking and no `newTitle` justified a
     *  mint. Surfaced rather than swallowed so the agent can fix the key while
     *  it still remembers what it meant. */
    rejected: Array<{ key: string; reason: string }>
    /** Existing undertakings a `newTitle` resembles. Advisory, never a block. */
    similar: Array<{ key: string; title: string }>
    /** What each existing target is joining: the strand's head, how many
     *  sessions already fed it, and the most recent few — the answer to "did
     *  other sessions contribute to this?", returned while the caller can still
     *  choose a different key. */
    context: Array<{
      key: string
      title: string
      head: string
      sessionCount: number
      recentSessions: Array<{ sessionId: string; title: string; date: string }>
    }>
    projectId: string
    /** The line this answer added; the person sees it marked new. */
    newLine: { key: string; title: string } | null
    /** Sittings filed now; one without a record yet is filed when it has one. */
    filed: string[]
    /** True when `--dryRun` was passed and nothing was written. */
    dryRun: boolean
  }
  /** The whole queue shape, not a restatement of it: a field added to
   *  `AssignmentQueue` and forgotten here would silently stop crossing the
   *  capability boundary, which is how `orphanedProposals` nearly shipped
   *  invisible to every agent that reads the queue. */
  'ai_activity.assignment.queue': AssignmentQueue
  'ai_activity.assignment.propose': {
    written: number
    paths: string[]
  }
  'ai_activity.chains.list': {
    chains: ProjectChainRollup[]
  }
  'ai_activity.session.set_project': {
    sessionId: string
  }
}

export const AI_ACTIVITY_CAPABILITIES: CapabilityAreaBlock<AiActivityCapabilityInputs, AiActivityCapabilityOutputs> = {
  'ai_activity.undertakings.list': {
    description: 'List a project\'s undertakings with their derived tails — the Thinking Organizer index view.',
    readOnly: true,
    flags: [
      { flag: 'projectId', required: true },
      { flag: 'section', required: false, note: 'filter to one section' },
    ],
    examples: [
      'thinkspc ai_activity.undertakings.list --projectId Garden',
      'thinkspc ai_activity.undertakings.list --projectId Garden --section garden-sec-beds',
      'thinkspc --json ai_activity.undertakings.list --projectId Garden   # everything the lines hold',
    ],
    run: async input => {
      assertNonEmptyString(input.projectId, 'projectId')
      const sections = await listSectionsBlock(input.projectId)
      if (input.section && !sections.some(({ key }) => key === input.section)) {
        throw new Error(`${input.projectId} has no section ${input.section}. It has: ${sections.map(({ key }) => key).join(', ') || 'none'}.`)
      }
      const undertakings = await listUndertakingsOrch(input.projectId, input.section)
      if (undertakings.length + sections.length > 0) return { undertakings, sections }
      return { undertakings, sections, projects: await listSessionProjectsBlock() }
    },
  },
  'ai_activity.undertaking.get': {
    description: 'Get one undertaking: stored head plus the tail derived from its chains.',
    readOnly: true,
    flags: [
      { flag: 'projectId', required: true },
      { flag: 'key', required: true },
    ],
    examples: [
      'thinkspc ai_activity.undertaking.get --projectId Garden --key garden-und-soil-tests',
    ],
    run: async input => {
      assertNonEmptyString(input.projectId, 'projectId')
      assertNonEmptyString(input.key, 'key')
      const undertaking = await getUndertakingOrch(input.projectId, input.key)
      return { undertaking }
    },
  },
  'ai_activity.undertaking.density': {
    description: 'Pre-bucketed density (active work per bucket) for one undertaking\'s sparkline, over a shared window so a column of strips aligns.',
    readOnly: true,
    flags: [
      { flag: 'projectId', required: true },
      { flag: 'key', required: true },
      { flag: 'buckets', required: false, note: 'number of equal-width buckets (default 10)' },
      { flag: 'from', required: false, note: 'shared window start YYYY-MM-DD, to align a column of strips' },
      { flag: 'to', required: false, note: 'shared window end YYYY-MM-DD' },
    ],
    examples: [
      'thinkspc ai_activity.undertaking.density --projectId Garden --key garden-und-soil-tests --buckets 12',
      'thinkspc ai_activity.undertaking.density --projectId Garden --key garden-und-soil-tests --buckets 12 --from 2026-05-01 --to 2026-07-31',
    ],
    run: async input => {
      assertNonEmptyString(input.projectId, 'projectId')
      assertNonEmptyString(input.key, 'key')
      return await getUndertakingDensityOrch(input.projectId, input.key, {
        buckets: input.buckets ?? 10,
        from: input.from,
        to: input.to,
      })
    },
  },
  'ai_activity.undertaking.update_head': {
    description: 'Rewrite an undertaking\'s head — the one line stating what came out.',
    readOnly: false,
    flags: [
      { flag: 'projectId', required: true },
      { flag: 'key', required: true },
      { flag: 'text', required: true, note: 'the one-line head; prefer --text-file for long text' },
    ],
    examples: [
      'thinkspc ai_activity.undertaking.update_head --projectId Garden --key garden-und-soil-tests --text "Drainage is the whole question; the fertiliser is noise around it."',
    ],
    run: async input => {
      assertNonEmptyString(input.projectId, 'projectId')
      assertNonEmptyString(input.key, 'key')
      assertNonEmptyString(input.text, 'text')
      return await updateUndertakingHeadOrch(input.projectId, input.key, input.text)
    },
  },
  'ai_activity.undertaking.tag': {
    description: 'Add, remove, accept, or reject tags on an undertaking, validated against the project vocabulary.',
    readOnly: false,
    flags: [
      { flag: 'projectId', required: true },
      { flag: 'key', required: true },
      { flag: 'add', required: false, note: 'comma-separated; must exist in tags.yaml unless --allowNew' },
      { flag: 'remove', required: false, note: 'comma-separated' },
      { flag: 'accept', required: false, note: 'promote proposedTags to tags' },
      { flag: 'reject', required: false, note: 'drop proposedTags' },
      { flag: 'allowNew', required: false, note: 'boolean flag; extends tags.yaml with the new tags' },
    ],
    examples: [
      'thinkspc ai_activity.undertaking.tag --projectId Garden --key garden-und-soil-tests --add "spring,bed 1"',
      'thinkspc ai_activity.undertaking.tag --projectId Garden --key garden-und-soil-tests --accept "machinery" --reject "source"',
      'thinkspc ai_activity.undertaking.tag --projectId Garden --key garden-und-soil-tests --add "raised-beds" --allowNew',
    ],
    run: async input => {
      assertNonEmptyString(input.projectId, 'projectId')
      assertNonEmptyString(input.key, 'key')
      return await tagUndertakingOrch(input.projectId, input.key, {
        add: input.add,
        remove: input.remove,
        accept: input.accept,
        reject: input.reject,
        allowNew: input.allowNew,
      })
    },
  },
  'ai_activity.assignment.record': {
    description:
      'Answer, from inside the session, which undertaking(s) it fed. Run it with --dryRun first: that resolves the keys, shows what a --newTitle resembles, and shows what each existing strand already holds (its head and the sessions that fed it) — all before anything is written. Then run it again without --dryRun to record. It is filed by itself, and the person can change it. A new line needs --newTitle, --section and --why, and only when none there is fits.',
    readOnly: false,
    flags: [
      { flag: 'sessionId', required: true, note: 'Claude Code session id, not the commit-footer slug' },
      { flag: 'undertakings', required: true, note: 'comma-separated undertaking keys; a session can feed several, and each becomes its own queue row' },
      { flag: 'newTitle', required: false, note: 'set when the session opened an undertaking that did not exist; describes exactly one new key, and without it an unknown key is refused as a typo' },
      { flag: 'head', required: false, note: 'one line of what came out; greedy, so put it last, no quotes needed' },
      { flag: 'section', required: false, note: 'needed with newTitle' },
      { flag: 'why', required: false, note: 'needed with newTitle: why none of the lines there are fits' },
      { flag: 'projectId', required: false, note: 'inferred from the session digest when omitted' },
      { flag: 'dryRun', required: false, note: 'boolean flag; resolves keys, shows what a newTitle resembles and what each existing strand already holds (head, session count, recent sessions), and writes nothing. Run this first.' },
    ],
    examples: [
      '# Look first: resolves the keys and shows what each strand already holds. Writes nothing.',
      'thinkspc ai_activity.assignment.record --dryRun --sessionId "3f3ea0fb-..." --undertakings garden-und-soil-tests',
      '# Then record.',
      'thinkspc ai_activity.assignment.record --sessionId "3f3ea0fb-..." --undertakings garden-und-soil-tests',
      'thinkspc ai_activity.assignment.record --sessionId "3f3ea0fb-..." --undertakings "garden-und-compost,garden-und-watering"',
      '# A key that does not exist is refused unless --newTitle says it is a mint.',
      'thinkspc ai_activity.assignment.record --dryRun --sessionId "3f3ea0fb-..." --undertakings garden-und-new-thing --newTitle "Raised bed plan" --section garden-sec-beds --why "No line there is about building beds" --projectId Garden',
      'thinkspc ai_activity.assignment.record --sessionId "3f3ea0fb-..." --undertakings garden-und-soil-tests --head Drainage is the whole question; the fertiliser is noise',
    ],
    run: async input => {
      assertNonEmptyString(input.sessionId, 'sessionId')
      if (!Array.isArray(input.undertakings) || input.undertakings.length === 0) {
        throw new Error('Missing required field: undertakings')
      }
      return await recordAssignmentOrch(input)
    },
    // The one write whose preview is the point rather than a courtesy: an agent
    // answering mid-session cannot see which keys exist or which strand it is
    // about to duplicate, and after the write it is too late to choose
    // differently. Shares its steps with the real path, so the two cannot drift.
    preview: async input => {
      assertNonEmptyString(input.sessionId, 'sessionId')
      if (!Array.isArray(input.undertakings) || input.undertakings.length === 0) {
        throw new Error('Missing required field: undertakings')
      }
      return await previewAssignmentRecordOrch(input)
    },
  },
  'ai_activity.assignment.queue': {
    description:
      'List chains that still owe a disposition, with what has been proposed for each. Read this before proposing.',
    readOnly: true,
    flags: [
      { flag: 'projectId', required: false, note: 'omit to sweep every project that has chains' },
    ],
    examples: [
      'thinkspc ai_activity.assignment.queue',
      'thinkspc ai_activity.assignment.queue --projectId Garden',
    ],
    run: async input => {
      return await getAssignmentQueueOrch(input.projectId)
    },
  },
  'ai_activity.assignment.propose': {
    description:
      'Propose which undertaking each chain belongs to. A proposal is a claim awaiting a human verdict, never an assignment — it changes nothing a reader depends on, which is why a pass may write one unattended.',
    readOnly: false,
    flags: [
      {
        flag: 'proposals',
        required: true,
        note: 'JSON array; prefer --proposals-file. Each: {sessionId, projectId, target, confidence, rationale}. target is {kind:"existing",key} | {kind:"new",title} | {kind:"bucket"}',
      },
      { flag: 'proposedBy', required: false, note: 'who is proposing; defaults to "agent"' },
    ],
    examples: [
      'thinkspc ai_activity.assignment.propose --proposals-file ./proposals.json --proposedBy kai',
      'thinkspc ai_activity.assignment.propose --proposals \'[{"sessionId":"3f3ea0fb-...","projectId":"Garden","target":{"kind":"existing","key":"garden-und-soil"},"confidence":0.9,"rationale":"same bed"}]\'',
    ],
    run: async input => {
      if (!Array.isArray(input.proposals) || input.proposals.length === 0) {
        throw new Error('Missing required field: proposals')
      }
      const proposedBy = input.proposedBy?.trim() || 'agent'
      return await proposeAssignmentsOrch(
        input.proposals.map(proposal => {
          assertNonEmptyString(proposal.sessionId, 'sessionId')
          assertNonEmptyString(proposal.projectId, 'projectId')
          return { ...proposal, proposedBy }
        }),
      )
    },
  },
  'ai_activity.chains.list': {
    description: 'List stored chain digests for a project, optionally by date range or undertaking.',
    readOnly: true,
    flags: [
      { flag: 'projectId', required: true },
      { flag: 'from', required: false, note: 'inclusive YYYY-MM-DD' },
      { flag: 'to', required: false, note: 'inclusive YYYY-MM-DD' },
      { flag: 'undertaking', required: false },
    ],
    examples: [
      'thinkspc ai_activity.chains.list --projectId Garden --from 2026-07-01',
      'thinkspc ai_activity.chains.list --projectId Garden --undertaking garden-und-soil-tests',
      'thinkspc --json ai_activity.chains.list --projectId Garden --from 2026-07-01   # also each session\'s summary and files',
    ],
    run: async input => {
      assertNonEmptyString(input.projectId, 'projectId')
      const chains = await listChainsOrch(input)
      return { chains }
    },
  },
  'ai_activity.session.set_project': {
    description: 'Re-file a session under the correct project — the repair path for projectId misattribution.',
    readOnly: false,
    flags: [
      { flag: 'projectId', required: true, note: 'where the session is now' },
      { flag: 'sessionId', required: true },
      { flag: 'toProjectId', required: true, note: 'where it belongs' },
    ],
    examples: ['thinkspc ai_activity.session.set_project --projectId Garden --sessionId "3f3ea0fb-..." --toProjectId Kitchen'],
    run: async input => {
      assertNonEmptyString(input.projectId, 'projectId')
      assertNonEmptyString(input.sessionId, 'sessionId')
      assertNonEmptyString(input.toProjectId, 'toProjectId')
      return await setSessionProjectOrch(
        input.projectId,
        input.sessionId,
        input.toProjectId,
      )
    },
  },
}
