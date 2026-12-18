import { SPAWNED_BY_TAG_RE } from '@/services/lego_blocks/units/sessionAuthorshipBlock'

// What a transcript's user messages say about a sitting: how many there were, and which one names its topic.
// Read by nativeAiSessionParserBlock as it walks a transcript; moved out of it to keep that file in bounds.

/** True if a user message body is just /clear, /export, etc. (slash command). */
function isSlashCommand(body: string): { is: boolean; name?: string } {
  const m = /<command-name>([^<]+)<\/command-name>/.exec(body)
  if (m) return { is: true, name: m[1].trim() }
  return { is: false }
}

function isLocalCommandCaveat(body: string): boolean {
  return body.startsWith('<local-command-caveat>')
}

export function isAutoCommit(body: string): boolean {
  return body.startsWith('You are writing a git commit message')
}

export function isTelegram(body: string): boolean {
  return body.includes('TELEGRAM MODE')
}

export interface UserMsgScan {
  count: number
  substantiveTopic: string
  fallbackTopic: string
}

export function emptyScan(): UserMsgScan {
  return { count: 0, substantiveTopic: '', fallbackTopic: '' }
}

export function ingestUserBody(scan: UserMsgScan, raw: string, topicEligible = true): void {
  const body = raw.trim()
  if (!body) return
  if (isLocalCommandCaveat(body)) return // caveat doesn't count as a real message
  const slash = isSlashCommand(body)
  if (slash.is) {
    if (!scan.fallbackTopic && slash.name) scan.fallbackTopic = `[${slash.name}]`
    scan.count += 1
    return
  }
  if (isAutoCommit(body)) {
    if (!scan.fallbackTopic) scan.fallbackTopic = '[auto commit message]'
    scan.count += 1
    return
  }
  scan.count += 1
  if (!scan.substantiveTopic && topicEligible) {
    // A peer's message opens with the harness's own wrapper line, and a
    // spawned kickoff with its `[spawned-by: …]` tag — neither says what the
    // work was about, so neither may become the topic.
    if (PEER_TOPIC_SKIP_RE.test(body)) {
      // Not the topic — but the peer's own first line beats "(no user message)"
      // for a worker whose every turn is a peer's.
      if (!scan.fallbackTopic) {
        const inner = /<cross-session-message[^>]*>\s*([^\n<][^\n]*)/.exec(body)?.[1]
        if (inner) scan.fallbackTopic = inner.trim().slice(0, 140)
      }
      return
    }
    const lines = body.split('\n')
    const first = SPAWNED_BY_TAG_RE.test(lines[0]) && lines.length > 1 ? lines[1] : lines[0]
    scan.substantiveTopic = first.slice(0, 140)
  }
}

// `<task-notification>` is here too: it only reaches a window's scan when an
// agent's own job landed inside agent work, and its XML is never a topic.
// `<local-command-stdout>` is a slash command's printed output (e.g. the
// "Compacted" notice), never what the sitting was about.
const PEER_TOPIC_SKIP_RE = /^(Another Claude session sent a message:|<cross-session-message\b|\[Cross-session (idle|delivery) notice\]|<task-notification>|<local-command-stdout>|<system-reminder>)/
