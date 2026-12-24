# How the security rules came to be

Moved word for word out of [SECURITY.md](../contracts/SECURITY.md) on 2026-12-24: when each rule was written, who asked for it or agreed to it, what went wrong before, and reasons that are not themselves a limit. The rules are there and, since later that day, in a file for each area beside it. Where the two differ, the contract is right.

Each heading is the rule a piece stood in.

## `sandbox: true`

- The Capacitor platform marker is inlined and the terminal-enabled flag comes from main via `terminal:enabled:getSync` for exactly this reason.

## Only the app's own page may use the bridge

- 2026-12-23

## The app window loads nothing but the app, and what it opens has no bridge

- 2026-12-23
- until then a link or script could load any site in the app window, with the preload

## A webview gets what main gives it, not what its tag asks for

- 2026-12-23

## What a page may change in the vault

- 2026-12-23
- Writing a git hook or a Claude Code hook and then asking for `vault:git` or `claudeCli:chat` was a way to run any command.

## Opening a vault file

- 2026-12-23

## `vault:git`

- 2026-12-23
- The tests of these seven rules are `frontend/tests/vaultWallsBlock.test.ts` and `windowWallsBlock.test.ts`.

## A web page prints in a shut window

- 2026-12-22
- it was SEC filings only

## A page made for a file to give away is printed, or run for its pictures, in a shut window

- 2026-12-23

## The reader's ad blocker stays in the reader

- 2026-10-23

## The reader notices a site's "verify you are human" check, and never helps a page past one

- 2026-12-17
- The window then shows the story's own text with the ways to the page.

## A transcript may be read a piece at a time, under the same lock as a whole read

- 2026-12-18

## A vault walk may start at one folder, and only inside the vault

- 2026-12-18

## The error log stays on this Mac, and what goes into it is untrusted text

- 2026-12-23

## A web card's page is told one word about its look, and nothing else

- 2026-12-18

## `system:account-first-name:get`

- 2026-12-22

## `system:selection-color:get`

- (2026-12-13)

## `vault:listFileStats`

- (2026-10-23)

## Linked folders are added only through the native picker

- approved 2026-11-23
- (`linkedFolders:open` had no caller and was removed 2026-12-23)

## A papers folder's text read takes `.md`, `.txt`, `.yaml` and `.yml`

- 2026-12-04, for the paper library's `areas.yaml` and `questions.yaml`

## Linked papers read like vault files but stay read-only

- (2026-11-23)
- (2026-11-24)

## A linked code folder can be a GitHub repo, read under the code-folder rules

- asked for 2026-11-29

## On the desktop, main runs it

- it was in local storage until 2026-12-22

## The saved GitHub token writes one thing: issues in the person's threads repository

- asked for by Anurag 2026-12-17, so his conversations need no second token
- 2026-12-22
- 2026-12-23
- 2026-12-17

## The app can bring a Claude Code session on screen in iTerm, start one the person has just said yes to (next rule), end one they have just said yes to storing (the rule after it), and do nothing else to a terminal

- asked for by Anurag 2026-12-17
- Three handlers for sessions there are.
- (2026-12-23)
- This is not the embedded terminal that was removed (locked decision "No embedded terminal"): the session stays in iTerm. macOS asks the person once whether the app may control iTerm (`NSAppleEventsUsageDescription`, and the apple-events entitlement for a hardened build).

## The app can say which iTerm tabs an ended Claude Code session has left, and go to one, without reading what a tab shows

- asked for by Anurag 2026-12-23

## A session opens beside its own kind, or in a new window.

- (Anurag, 2026-12-23: a session about something else had opened among one project's workers)

## A page can ask for a new Claude Code session, but never say what it is told

- agreed with Anurag 2026-12-22

## The app ends one idle Claude Code session, when the person says yes to storing it, and never more than that one

- asked for by Anurag 2026-12-23
- 2026-12-23

## The app can show the pictures a Claude Code session showed the person, and opens nothing else in a temporary folder

- asked for by Anurag 2026-12-22

## Engines: code from outside this repository in the main process, only by the build and only by a yes

- agreed with Anurag 2026-12-22

## A page can say whether the local model should run, and do nothing to the program that runs it

- asked for by Anurag 2026-12-23

## The AI keys are held outside the page, and used where they are held

- (2026-12-22, approved by Anurag)
- Until then they were plain text in localStorage.

## Sign-ins of Claude Code, Codex and `az` never reach the renderer either

- four handlers returned them until this date

## A question marked "only on this Mac" is checked where it is sent

- 2026-12-23

## The app's name can change; the key to its saved secrets cannot

- 2026-12-22

## A secret store never wipes itself

- 2026-12-24

## A personal tab's secret is tied to one host, and main alone uses it

- 2026-12-10

## A personal tab's file functions stay inside its folders, and that is a guard, not a sandbox

- 2026-12-18

## A personal tab may read and write any text file in the vault

- Anurag 2026-12-23: a tab has complete access

## A personal tab's documents are parsed in a sandboxed window, and their passwords never leave main

- 2026-12-18
- PDFs, spreadsheets and zips come from banks and brokers: bytes we did not make.

## A protected PDF opens in the app's own reader as an unlocked copy, never with its password

- 2026-12-20

## A personal tab's mail is reached by main only, read-only unless the tab marks, and its password never leaves main

- 2026-12-20
- A renderer has no TCP, and mail servers stay out of the CSP.
- approved by Anurag 2026-12-22

## A tab's SQL reads only the rows the tab hands it, in memory, and reaches nothing

- 2026-12-21
- (R22, 2026-12-21)

## Vault HTML pages are served one folder at a time

- approved 2026-10-08

## A drawing's handshake carries a step and short names, and nothing else

- 2026-12-18
- The served folder, the partition and the sandbox are exactly as before.

## A drawing's details are Markdown text the app lays out, and their only live links are the drawing's own steps and things

- approved by Anurag 2026-12-19

## A live page may ask for a topic, or for another interactive page, by name, and the Textbooks tab decides

- 2026-12-23

## A drawing in the app gets a model's numbers from a linked code folder only after the person says yes in the app

- approved by Anurag 2026-12-18

## Outside Electron, a vault HTML page never shares the app's origin

- 2026-10-16

## EPUB content never runs script

- (2026-10-20)

## The static web build talks only to its own origin and holds no secrets

- (2026-10-16)

## Vault files that become markup are validated before any string is built

- 2026-10-16
- A string in a number field (`"strokeWidth": "1\"/><image onerror=…>"`) was enough to run script in the app with vault access.

## The app window never leaves the app document, and outside files enter only through the vault check.

- (approved 2026-10-16)

## The app writes to another program's config only on an explicit button, to fixed paths, and reversibly

- approved 2026-10-10

## Every child process must run with `cwd` pinned to the vault root

- . macOS bills all file access by app-spawned children (claude CLI, scheduler runner agents, PTYs) to the APP's TCC identity — an unpinned child roaming from `/` or `$HOME` is what caused the "Thinking Space wants access to Desktop/Documents/Downloads/Network Volumes" prompt storm (fixed 2026-07-17:
- so ad-hoc signing (pre-2026-07-16) reset all grants on every rebuild

## The renderer never authorizes a folder by naming it

- (2026-12-11; four handlers did)

## Handlers that take a name or a prompt, not a path

- (written down 2026-12-23)

## A schedule's command is saved only by the person's yes

- 2026-12-23
- until then a page could have any command run

## The Open Source AI base URL joins the app's CSP

- (documented 2026-12-11)

## `thinkspc sessions` (asked for by Anurag 2026-12-23) starts 

- (asked for by Anurag 2026-12-23)

## `--worktree` only adds

- 2026-12-24

## every setting except a secret can be changed by an agent working for the person on this Mac

- (Anurag, 2026-12-22)
