# AIKit: asking an AI, and the AI sessions on this Mac

**To ask an AI something, read only the first part.** The rest is about Claude Code sessions, the plan's week, and Threads (work kept as conversations on GitHub).

Everything here comes from the one import, whatever kit it is in: `import { … } from '@/components/kit'`. The other kits, and which piece answers which need: [the map](../KIT.md).

On this page: [Asking](#asking), [AI sessions](#ai-sessions), [The plan's week](#the-plans-week), [Threads and So Far](#threads-and-so-far).

## Asking

Give the button `busy` with `useTabTaskBlock` ([UIKit](uikit-pages.md#nothing-to-show-still-loading-something-broke-done)): an answer takes seconds, and can fail.

| Piece | What it does |
|---|---|
| `askTabAiOrch` | Asks the AI set up in Settings; returns its answer as text. Throws a plain sentence when none is set up. `askTabAiOrch(prompt, { tab, instructions, onlyOnThisMac: true })` is for what must not leave the computer (a confidential interview, a medical letter): only the local model from Settings is asked, and only when its address is this Mac and it is not one of Ollama's `-cloud` models. When there is none it throws, and **no other AI is ever asked instead**; show the sentence. It cannot see through a gateway the person runs themselves on this Mac that passes questions on. Desktop app only. |
| `readTabLocalAiOrch` | Whether such an AI answers now, without asking it anything: a `TabLocalAiBlock`, `{ ready, model }` or `{ ready: false, why }`. For the line that tells the person which AI will read their words. |

## AI sessions

| Piece | What it does |
|---|---|
| `useOpenSessionsBlock` | The Claude Code sessions open on this Mac (a `UseOpenSessionsBlock`): `sessions` are `OpenSessionBlock`s (`state` is `busy`, `waiting` or `quiet`, `waitingFor`, `since`, `limitResetsAt` when a usage limit stopped it in the middle of its work, `warmUntil` when it is idle and its cache is still warm until then, `projectLabel`, `about`), `show(id)` goes to one's iTerm tab or opens a tab that resumes it, `searchClosed(words)` finds `ClosedSessionBlock`s. `store(id)` closes an idle one with its iTerm tab, to be opened again by `show`: the app asks the person first (`cancelled` when they say no), and it throws the reason when one cannot be stored. `leftovers()` says of each idle one, by its id, what closing it now would leave behind (a `ClaudeSessionLeftoversBlock`: files not committed, commits not merged, a command still running, the memory it holds); it runs git, so ask once a minute at most. `start({ kind: 'coordinate', project, topic?, share? })` or `start({ kind: 'topic', project, topic })` starts one for a project of the person's: the app makes its name, folder and first message and asks the person before every start (`cancelled` when they say no), and goes to it when it is open already. When `show` or `start` answers `opened-tab`, its tab is there but the session is not yet: `await untilOpen()` before you stop showing the work. A tab cannot give it words of its own, and nothing can be typed into a session from here. Desktop app only: `available` says so. |
| `useLeftSessionTabsBlock` | A `UseLeftSessionTabsBlock`: the iTerm tabs whose Claude Code session has ended (a restart ends them all) and that hold only an idle shell now: `tabs` are `LeftSessionTabBlock`s (`title` when the session's own is still on it, `folder`, `projectLabel`, `place` in its window, `session` with the id of its conversation when one of that title is known), `show(id)` goes to one, `choices(id)` are the conversations of its folder (`LeftTabChoiceBlock`s) when it is for the person to say which was in it, `close(id)` closes the empty tab after the app has asked the person. Open its conversation again with `show` of `useOpenSessionsBlock`. Empty outside the desktop app. |
| `useNamedSessionsBlock` | What the app knows of AI sessions by the name they were given (`claude -n`, /rename): `useNamedSessionsBlock(names)` → by name, a `NamedSessionInfoBlock` (`isLive`, `lastActiveAt`, `projectLabel`, `model`, `activeMs`, `latestSummary` with its day, `sittings`, `files`). A name this computer has no transcript of is absent. It reads stored summaries and never asks a model for one. |
| `SessionTimelineBlock` | AI sessions on a thread of time, by month, in the order given: `<SessionTimelineBlock sessions={…} onResume={show} />`. A `TimelineSessionBlock` is `{ id, day, from, until, facts }`; `facts` is what the page knows (`title`, `summary`, `activeMs`, `claudeId`, `canRead`), or `null` to have the stored title and summary read (`fallbackTitle` where there is none). `note` is a quiet word after the date. A click opens the summary, the pictures it showed, Open transcript and Resume session (`onResume` is `null` where that cannot be done; give its promise back and the button says "Resuming…" until then); `actionsFor` adds the page's own. `tone` colours the dots, `first` is how many are shown before "n more". For open sessions use `useOpenSessionsBlock`. |
| `SessionTranscriptBlock` | What was said, over the page: `sittingId` (a sitting's `id`, its id in the stored records, or `null` for closed) and `onClose`. Give several ids to read them as one, with one search across them, and `topic` to say what they are about together. Each is loaded whole, so not more than about 20. |
| `useSessionSummaryBlock` | The stored title and summary of one AI session: `useSessionSummaryBlock(sittingId)` → `{ title, summary, startedIso, activeMs, claudeId }`, `undefined` until read, `null` when none was made. It never asks a model. The conversation itself is `SessionTranscriptBlock`, behind a button called "Open transcript", as in AI Activity. |
| `SessionShownFilesBlock` | The pictures a Claude Code session showed the person, newest first and numbered in the order they came, so that "number 3" means the same in both places: `<SessionShownFilesBlock sessionId={id} label="Shown to you" />`; `since` and `until` keep it to one stretch of time. A click makes one large. It looks again while on screen, and draws nothing when there are none. They are read from Claude Code's temporary folder and never kept: once it is cleared, only their names and captions are left. Desktop app only. |
| `sittingAtBlock` | The sitting a named session was in at a moment: `sittingAtBlock(session, at)`. |
| `coordinatorNameBlock` | The name a project's coordinator goes by, as `start` gives it: `coordinatorNameBlock('my-project')` → `my-project-coordinator`. |
| `topicSessionNameBlock` | The name of a session started for one topic: `topicSessionNameBlock('my-project', 12)` → `w-my-project-12`. |
| `coordinateWordsBlock` | What a project's coordinator is told: `coordinateWordsBlock({ project, name, topic, share })`, the same text a new one starts with. For a session that is open already: the app never types into a terminal, so copy it with `copyTabTextOrch`, go to its tab with `show`, and the person pastes it. |

## The plan's week

| Piece | What it does |
|---|---|
| `usePlanWeekBlock` | Where the week of the person's Claude plan stands: `usePlanWeekBlock()` → a `PlanWeekBlock` `{ percent, endsAt }` (`endsAt` ISO), or `null` where it is not known: outside the desktop app, without a plan, or when the last reading is of a week that has ended. |
| `useWeekShareUsedBlock` | How much of the week's usage some Claude Code sessions have taken since a moment: `useWeekShareUsedBlock(since, sessionIds)` → a `WeekShareUsedBlock` `{ percent, isMeasured, endsAt, isOver }`, or `null` until read and while `since` is `null`. `percent` is of the whole week, measured from the plan's own meter; when `isMeasured` is false, 0 only means not known. |

## Threads and So Far

**Only for a page about Threads or So Far**, such as Build. Not a way to read GitHub: for that, `requestWithTabSecretOrch` in [ServiceKit](servicekit.md#keys-and-sign-ins).

| Piece | What it does |
|---|---|
| `githubThreadsOrch` | Conversations kept as issues in the private GitHub repository the person chose in Settings (Projects, Conversations on GitHub; until then, their own one called `threads`), with the GitHub token saved in Settings: `available`, `known` (what was read last, at once), `look` (ask what is new, or everything), `brief` (the words of a brief attached to an issue, by the `briefArtifact` of the post that names it; text from the network, so show it with `MarkdownTextBlock`), `comment`, `open` (one inside another), `move` (inside another instead of where it is), `close`, `removeLabel`. `known` and `look` give the `GithubThreadIssueBlock`s with a `revision`; pass the one on screen to `look` and it gives `null` when nothing changed. Call `known` after a write: it already has it. No other repository can be reached. Desktop app only. |
| `GithubThreadsErrorBlock` | **An error to catch, not something to draw.** What each call of `githubThreadsOrch` throws. Its `problem` is `no-token`, `no-access`, `read-only`, `public` or `failed`, so the page can say what to fix. |
| `readThreadPostBlock` | What a post in that repository says: `readThreadPostBlock(body)` → a `ThreadPostBlock` `{ session, to, text, work }`. `session` is the AI session that wrote it with `thinkspc threads` (null for the person's own), `to` whom it asks to look, and `work` a `ThreadWorkMarkBlock` when it says a session started on the topic, stopped, or has a result (`checks`, `review`, `link`). A post with a brief has `briefArtifact`, the number of the document attached to the topic, or, in older ones, `brief`, its words. |
| `isQuietThreadPostBlock` | Whether a post only says that a session started or stopped: true, but nothing to read. |
| `threadWorkSpellsBlock` | From when to when each session was on a topic, out of its posts, oldest first: `ThreadWorkSpellBlock`s `{ session, id, from, until }`, `until` null while it is on it. A session that took the topic over, or was opened anew under its name, ends the one before; a result ends everyone's. |
| `threadWorkersSinceBlock` | Whose usage counts for a share of the week given at a moment: `threadWorkersSinceBlock(posts, since)` → the ids of the sessions that were on the topic then or later. `thinkspc threads share` counts the same. |
| `threadGivenBlock` | What a topic was given last (`threads give`): `{ share, until, at }`, or `null`. How much is used: `useWeekShareUsedBlock` with `threadWorkersSinceBlock`. |
| `threadHearerBlock` | The session that is woken by the person's words in a topic: the one they name with @, else the one that spoke last. Takes the posts before, the opening too, and the words. |
| `threadAnsweredBlock` | The session their last words went to, whether nobody has spoken since, and whether it is still on the topic; or `null`. |
| `threadStateBlock` | The post that says where the work on a topic stands now (`threads state`, `threads pause`), or `null`. |
| `readThreadStatePageBlock`, `THREAD_STATE_FOR_PERSON_BLOCK` | That post's words in parts: `lead`, one sentence for the person, and `parts`, a list under each heading. The second names the headings the person reads; fold the others. Type `ThreadStatePageBlock`. |
| `threadRemindOnBlock` | The day from which a topic waits for the person (`threads remind`), or `null` when none is named or they spoke in it since. |
| `threadPausedBlock` | The words a topic was set aside with (`threads pause`), or `null` when it is not, or was taken up again. |
| `weekShareInBlock` | The part of the week the person last gave a coordinator for a project's ideas, out of a channel's posts, oldest first: `{ to, share, at }`, or `null` when there is none or it was ended. Only the person's own posts count. `thinkspc threads share` reads the same. |
| `writeWeekShareBlock` | The sentence that gives it, or ends it with `share: null`: `writeWeekShareBlock({ to, share: 10 })`. Post it as the person in the project's general channel. |
| `readSoFarSectionsOrch` | The sections of one project in So Far, and its lines with the topics each names, as a `SoFarSectionsBlock` `{ sections, lines }`: for a tab that puts its own things where they belong there. `readSoFarSectionsOrch(project)` takes any name of the project; `null` when So Far has no sections for it. It reads and never writes. |
