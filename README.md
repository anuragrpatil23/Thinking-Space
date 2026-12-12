# Thinking Space

A good base that your AI agent turns into your own tool.

[![License: AGPL-3.0 (non-commercial)](https://img.shields.io/badge/License-AGPL--3.0%20(non--commercial)-blue.svg)](LICENSE)

## What this is

Everyone keeps track of things a little differently, and the small tools people want are just as different. Nobody could guess them all and ship them in one app. But your agent can build the ones you want, as long as it has something good to start from.

Thinking Space is a good base for that. It's an app that sits on a folder of plain files that you own, and it's written so that an agent can change it. You tell your agent what you want in your own words, and it builds that as a tab in the app. If you want it to work differently next month, you ask again.

## Making it yours

You need the app's source on your computer, and [your agent can set that up](#start-from-source). Then open that folder in Claude Code, or whichever coding agent you use, and tell it what you want. Something like:

> I've been making the same chili for years and I change something every time. I want every version in here, with what I changed and how it came out, so I can go back to the good one.

It could also be your garden, with what you planted in each bed and how it did that year. Or the language you're learning, built from the sentences you actually got wrong. Or a kitchen renovation, where half the work is remembering who said what and who you're waiting on.

The agent follows a guide that comes with the app. It asks you a question or two, builds the tab, and shows it to you on screen before it says it's done. You never have to look at the code.

Your tab gets its own icon on the side, and it's made from the same pieces as the rest of the app, so it looks like it belongs there. What you put in it is saved as Markdown and CSV files in your folder, and any editor can open them, with or without this app. The code for your tab goes in a git repository of your own, which means updating the app never touches what you built.

There are four small sample tabs if you want to look at some first. Turn them on in Settings, Developer, Show sample tabs.

You can change the app itself too. Your agent makes a copy of the source that belongs to you, changes it, and installs the new build in a couple of minutes. The previous build is kept, so if you don't like the change you can go back.

## What's already there

The app already does the everyday things you need around a folder of notes, so your agent doesn't have to build those first. Your tabs can build on top of them.

You start by pointing the app at a folder. It can be notes you already have, something in iCloud, or an empty folder. Obsidian can use the same folder without conflict.

There's a reader and editor for what ends up in there: Markdown with `[[wikilinks]]` and maths, PDFs, books, tables, drawings and HTML pages. If you highlight something or write on it by hand, that's saved as a file in your folder too.

The organizer keeps track of projects and tasks, and leaves your folders the way you like them. The home canvas is for post-its and live notes. AI Activity reads the session transcripts already on your computer and shows you what you and your agents worked on, by project and by day.

You can also schedule an agent to run at set times, even when the app is closed. Any agent can use a small command called `thinkspc` to write tasks, plans and notes into your folder in the right shape.

## Why plain files

You can read a file and so can your agent, and neither of you needs anything in between. The files are yours, they sync with whatever you already use, and a text file you save today will still open long after this app is gone.

The other reason is that what you and your agent work out gets kept. The notes, the decisions, and which session touched what are all in the folder, so the next session can start from where the last one ended.

## Download

- macOS (Apple Silicon): [Thinking Space 2.10.0 arm64 DMG](https://github.com/anuragrpatil23/Thinking-Space/releases/download/v2.10.0/Thinking.Space-2.10.0-arm64.dmg)
- macOS (Intel): [Thinking Space 2.10.0 x64 DMG](https://github.com/anuragrpatil23/Thinking-Space/releases/download/v2.10.0/Thinking.Space-2.10.0-x64.dmg)
- Windows (x64): [Thinking Space 2.10.0 x64 Setup](https://github.com/anuragrpatil23/Thinking-Space/releases/download/v2.10.0/Thinking.Space.Setup.2.10.0-x64.exe)
- iPhone and iPad: there is an iOS app, but it is not distributed yet. It builds from source with Xcode.
- Everything else: [GitHub Releases](https://github.com/anuragrpatil23/Thinking-Space/releases)

The download is enough to use what's already there. To build tabs or change the app, your agent needs the source.

## Start from source

The easy way is to let your agent do it. Paste this into Claude Code or any coding agent:

> Clone https://github.com/anuragrpatil23/Thinking-Space, read CLAUDE.md, then run `./build.sh install` and `./build.sh dev` and tell me when it is up.

Every agent starts at `CLAUDE.md`. It points the agent to the right guide for whatever you asked for. If you don't code, just say so, and the agent will follow [the guide for that](docs/workflows/README.md).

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

## How it's built

Your notes are Markdown files with a few lines of metadata at the top. There's no database and no server. The app keeps a cache so it's fast, and it can always rebuild that cache from your files.

The app can only touch the folder you chose. The part that shows your notes is sandboxed, and every file operation goes through a guarded process. On a Mac it asks for permission to that one folder.

The code is laid out so an agent can find its way around. There's [one guide for each kind of job](docs/workflows/README.md) and [a short file for each area](docs/reference/blocks/README.md) on why the code is the way it is. Checks fail when the docs and the code stop matching. Tabs are built from [one shared kit](docs/personal-tabs/README.md) and nothing else, and that's why they look and behave like the rest of the app.

It uses React, TypeScript and Vite, Electron on the desktop, Capacitor on iOS, CodeMirror for editing and Excalidraw for drawing.

## Contributing

Most of this repository was written by an agent, and that's the easiest way to change it too. Fork it, point your agent at `CLAUDE.md`, make the change, and open a pull request.

A few files guard the sandbox, the folder boundary and stored credentials. They have a warning at the top, and the maintainer has to review any change to them. Everything else is open.

## License

AGPL-3.0 for non-commercial use. Commercial use needs a commercial license.

| Use | Allowed? |
| --- | --- |
| Personal, research, educational | Yes |
| Self-hosted, non-commercial | Yes, with attribution |
| Fork and modify, non-commercial | Yes, share source under AGPL-3.0 |
| Commercial use, SaaS, rebranding | Needs a commercial license |

See [LICENSE](LICENSE) for the full terms. For commercial licensing, contact the maintainer.

Copyright (C) 2026 Anurag Patil. All rights reserved.
