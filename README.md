# Thinking Space

A base that your AI turns into your own tool.

[![License: AGPL-3.0 (non-commercial)](https://img.shields.io/badge/License-AGPL--3.0%20(non--commercial)-blue.svg)](LICENSE)

## What this is

I work with an AI all day, and at some point I noticed that every tool I wanted was a little different from the one that existed. A reading list that works the way I read. A place to study companies. A log of what my agents and I actually did this week. None of these is worth a company building it, and all of them are easy for an agent to build if it has something solid to build on.

Thinking Space is that something. It is an app that sits on a folder of plain files you own, and it is written so that an AI agent can change it for you. You say what you want in ordinary words, your agent builds it as a tab in the app, and from then on it is yours.

It is not a product with a list of features to compare. It is a starting point. What it becomes depends on what you ask your agent for.

## How you make it yours

Open the app's folder in Claude Code, or whichever coding agent you use, and say what you want:

> I keep my reading list in a spreadsheet. I want it in here, with a page for each book and my notes.

The agent follows a guide that ships with the app. It asks you a question or two, builds the tab, and shows it to you on screen before it calls it done. You never have to look at code.

What you end up with:

- **Your own tab**, with its own icon in the side rail, built from the same pieces as the rest of the app so it looks like it belongs there.
- **Your data as plain files** in your folder. Markdown and CSV, readable in any editor, with or without this app.
- **Your tab's code in your own git repository**, separate from the app's, so updating the app never touches what you built.

There are four small sample tabs in the app to show what a tab can be. Turn them on in Settings, Developer, Show sample tabs.

If you want to change the app itself and not only add a tab, that works too. Your agent makes a copy of the source that belongs to you, changes it, and installs the new build in a couple of minutes. The previous build is kept, so a bad change can be undone.

## What is already in the base

These are the parts everyone starts with. I built them because I needed them, and they are what a new tab gets to stand on.

- **Your folder.** Point the app at any folder: an existing notes vault, an iCloud folder, an empty one. Everything is files. There is no database and no server.
- **A reader and editor** for what lands in the folder: Markdown with `[[wikilinks]]` and maths, PDFs, books, tables, drawings, HTML pages. Highlights and handwriting are kept as files in your folder too.
- **An organizer** for projects and tasks, where the hierarchy lives in each note's metadata and your folders stay however you like them.
- **AI Activity**, which reads the session transcripts already on your computer and shows what you and your agents worked on, by project and by day.
- **A home canvas** of post-its and live notes.
- **Schedules** that run an agent at set times whether the app is open or not.
- **A small command, `thinkspc`,** that lets any agent write tasks, plans and notes into your folder in the right shape.

It works beside Obsidian on the same folder without conflict.

## Why plain files

Files in a folder are the one thing both you and an AI can read and write without anything in between. Agents already know how to work with files. You own them, they sync with whatever you already use, and a text file saved today will still open long after this app is gone.

It also means what you and your agent work out is kept. The notes, the decisions and the record of which session touched what are all in the folder, so the next session starts from where the last one ended.

## Download

- macOS (Apple Silicon): [Thinking Space 2.10.0 arm64 DMG](https://github.com/anuragrpatil23/Thinking-Space/releases/download/v2.10.0/Thinking.Space-2.10.0-arm64.dmg)
- macOS (Intel): [Thinking Space 2.10.0 x64 DMG](https://github.com/anuragrpatil23/Thinking-Space/releases/download/v2.10.0/Thinking.Space-2.10.0-x64.dmg)
- Windows (x64): [Thinking Space 2.10.0 x64 Setup](https://github.com/anuragrpatil23/Thinking-Space/releases/download/v2.10.0/Thinking.Space.Setup.2.10.0-x64.exe)
- iPhone and iPad: there is an iOS app, but it is not distributed yet. It builds from source with Xcode.
- Everything else: [GitHub Releases](https://github.com/anuragrpatil23/Thinking-Space/releases)

The downloaded app is enough to use the base. To have your agent build tabs or change the app, it needs the source, which is the next section.

## Start from source

The easy way is to hand it to your agent. Paste this into Claude Code or any coding agent:

> Clone https://github.com/anuragrpatil23/Thinking-Space, read CLAUDE.md, then run `./build.sh install` and `./build.sh dev` and tell me when it is up.

`CLAUDE.md` is where every agent starts. It holds the rules and a table that sends the agent to the one guide for the job it was given. If you do not code, say so, and the agent will follow [the guide for that](docs/workflows/README.md).

<details>
<summary>Doing it by hand</summary>

You need [Node.js](https://nodejs.org/) 22 or newer.

```bash
git clone https://github.com/anuragrpatil23/Thinking-Space.git
cd Thinking-Space
./build.sh install   # install everything
./build.sh dev       # the app at http://localhost:5173
```

| Command | What it does |
|---|---|
| `./build.sh dev` | start the dev server |
| `./build.sh electron` | build and open the desktop app |
| `./build.sh mac` / `win` / `linux` | package an installer |
| `./build.sh ios` | build for iOS and open Xcode |
| `cd frontend && npm run check` | type checks, lint and tests in one command |

</details>

## What it looks like

<p align="center">
  <img src="docs/screenshots/home-dashboard.jpg" alt="The home canvas" width="900" />
  <br />
  <em>Home, with what you and your agents did by project and by day</em>
</p>

<p align="center">
  <img src="docs/screenshots/explorer-workspace.jpg" alt="The explorer and a note" width="900" />
  <br />
  <em>The folder on the left, a note on the right</em>
</p>

<p align="center">
  <img src="docs/screenshots/organizer-workspace.jpg" alt="The organizer" width="900" />
  <br />
  <em>The organizer</em>
</p>

## How it is built

- **Your data is files.** Markdown with a few lines of metadata at the top. The app keeps a cache so it is fast, and the cache can always be rebuilt from the files.
- **The app can only touch the folder you chose.** The part that shows your notes is sandboxed, and every file operation goes through a guarded process. On a Mac it asks for permission to one folder.
- **The code is laid out for an agent to work in.** Small named pieces, one guide per kind of job in [docs/workflows](docs/workflows/README.md), a short file per area explaining why the code is shaped the way it is in [docs/reference/blocks](docs/reference/blocks/README.md), and checks that fail when a doc and the code drift apart.
- **Tabs are built from a kit.** A tab imports one set of shared pieces and nothing else, which is why a tab your agent builds looks and behaves like the rest of the app. The details are in [docs/personal-tabs](docs/personal-tabs/README.md).

Under it: React, TypeScript and Vite, Electron on the desktop, Capacitor on iOS, CodeMirror for editing, Excalidraw for drawing.

## Contributing

Most of this repository was written by an agent working with me, and that is how I would change it too. Fork it, point your agent at `CLAUDE.md`, make the change, and open a pull request.

A few files guard the sandbox, the folder boundary and stored credentials. They carry a warning at the top and need my review. Everything else is open.

## License

AGPL-3.0 for non-commercial use. Commercial use needs a commercial license.

| Use | Allowed? |
| --- | --- |
| Personal, research, educational | Yes |
| Self-hosted, non-commercial | Yes, with attribution |
| Fork and modify, non-commercial | Yes, share source under AGPL-3.0 |
| Commercial use, SaaS, rebranding | Needs a commercial license |

See [LICENSE](LICENSE) for the full terms. For commercial licensing, contact me.

Copyright (C) 2026 Anurag Patil. All rights reserved.
