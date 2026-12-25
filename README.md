# Thinking Space platform

[![License: AGPL-3.0 (non-commercial)](https://img.shields.io/badge/License-AGPL--3.0%20(non--commercial)-blue.svg)](LICENSE)

Thinking Space makes it easy to think and act on things that you care about.

Everyone thinks differently, and hence the best possible app is the one that you build easily. Thinking Space is the platform that enables this. You start with a good app that's easy for AI agents to work with, and build the rest. Thinking Space comes with a solid set of core functions, like the ability to read and write files in a performant manner, work with services over the internet in a secure manner, work with local AI models, and productivity features to show how you worked with your AI agent, plus a whole set of readers and editors: Markdown, PDF, etc. It has a well-defined kit that AI agents can use to build custom tabs with. A tab is a rich application on its own that can use any service, and read and write files.

You don't need to know how to code. [Set up your own copy](#set-up-your-own-copy), or [download the app](#download) and try it first.

<p align="center">
  <img src="docs/screenshots/note.jpg" alt="A folder of notes, with one open" width="900" />
  <br />
  <em>Your folder on the left, a note on the right</em>
</p>

## What you get

- **Your own copy.** The app is built from source on your computer. You can change any part of it, and go back to the previous build if you don't like the change. It can have [its own name and icon](docs/reference/APP-IDENTITY.md) too: "Maya's Desk, built on Thinking Space platform".
- **Your files.** Your notes are plain Markdown files in a folder you choose, which the app calls your vault. Any editor can open them, with or without this app.

  <p align="center">
    <img src="docs/screenshots/new-note.jpg" alt="The new note screen, with a note half written" width="900" />
    <br />
    <em>Writing a new note. It is a Markdown file, saved to your folder as you type.</em>
  </p>

- **Tabs made for you.** A personal tab is a page built for one thing you do, with its own icon on the side: a reading list, a training log, a research project. You or your agent build it from [the kit](docs/personal-tabs/README.md), the same pieces the app is made of. What you put in it is saved as files in your vault.
- **A space for each part of your life.** Thinking Space profiles keep work and home apart in the desktop app. Each has its own folder, windows and sign-ins.
- **AI on your own computer.** Connect a model running on your machine, with Ollama, LM Studio or MLX, and what you ask it stays there. You can also use Claude or OpenAI with your own account or key.
- **Mac, iPhone and iPad.** The same app and the same tabs, on the same files. There is a Windows app too.

<p align="center">
  <img src="docs/screenshots/home-canvas.jpg" alt="The Home canvas: a drawing, a note, a web page and a few short notes laid out on a board" width="900" />
  <br />
  <em>Home is a canvas. Put notes, drawings and web pages on it, next to what you are thinking.</em>
</p>

## Personal tabs

A personal tab is a page built for one thing you do. It has its own icon on the side, and it can be as simple as a list or as large as an app. You tell your agent what you want, and it builds the tab from the kit. The code goes in your own repository, and what you put in the tab is saved as files in your vault.

Three example tabs come with the app, filled with made-up files. To try one, open Settings, Your tabs, Example tabs, and press Try it. You can remove it in the same place.

<p align="center">
  <img src="docs/screenshots/interviews.jpg" alt="The Interviews tab: a grid of 24 interviews against five themes" width="900" />
  <br />
  <em>Interviews, one of the example tabs. The people in it are made up.</em>
</p>

### Interviews

For anyone who learns by asking people: a student, a journalist, a researcher. You mark passages in your transcripts by theme, and a grid shows who said what, and who said the opposite. It also reads what you write from them. If you write "almost all" and 13 of 24 people said it, it tells you.

An AI can look for passages you missed. People often speak in confidence, so the tab only asks a model running on your Mac. If there is none, it asks nobody. Models make up quotations, so each one is checked against the transcript, and dropped if the words are not there. You say yes or no to the rest.

### Asked for

For a founder with customers. It keeps who asked for what, in their own words. On the day you ship something, it lists everyone who asked for it, with a reply to each that you can change, copy and send yourself.

It uses your mail and GitHub. You choose which mail it reads, such as a Gmail label, and it only reads. New GitHub issues come in too, and a release that names an issue marks that request as shipped. The tab has its own settings page and its own sign-ins. An AI can write a reply for you, if you ask it to.

### Past papers

For a student with exams coming. In the Mac app, it cuts a PDF of an old paper into its questions, and you fix any it got wrong. You answer beside the printed question, by typing or by hand with a pencil, and give yourself a mark. Each try is a note of its own, so you can look back at the earlier ones.

From the marks, it works out what to do tonight: the questions likely to bring you the most marks in the time you have, and one you knew before, to see if you still do. It uses no service and no AI. It is arithmetic on your own files.

## Where AI fits

AI is not the point of Thinking Space, and you can use it with none.

But everything in it is a plain file, so any AI can read what you wrote and write next to it. Working together needs no special feature. What you work out is kept in your files, so the next session starts where the last one ended.

Anything more is a tab you can build. If you run several AI agents, for example, a page to keep an eye on them is a personal tab like any other.

## Set up your own copy

You need a Mac with macOS 12 (Monterey) or later, and a coding agent, such as Claude Code. Paste this to it:

> Clone https://github.com/anuragrpatil23/Thinking-Space (a plain clone, not a fork) and read CLAUDE.md. I don't code. Set up my own copy of the app, then build me a personal tab for …

Finish the sentence with something you actually do. The first setup takes about 15 to 30 minutes and a few GB of space. Your agent does the work, asks you a question or two, and tells you before anything needs your password. After that, a change takes a few minutes.

The app builds for Windows and Linux too, but these steps are written for a Mac.

Your tab's code goes in a private repository of your own, so updating the app never touches what you built.

The steps your agent follows are in [Set up a person's own copy](docs/workflows/set-up-a-persons-copy.md) and [Build a personal tab](docs/workflows/build-a-personal-tab.md).

**Want ideas first?** Try the [example tabs](#personal-tabs).

## Download

**On a Mac, the app needs macOS 12 (Monterey) or later.** To see your version, open Apple menu > About This Mac. If it is below 12, check in Software Update whether Apple offers a newer macOS for that Mac; if not, sorry, the app cannot run there.

- macOS 12 or later (Apple Silicon): [Thinking Space 2.12.0 arm64 DMG](https://github.com/anuragrpatil23/Thinking-Space/releases/download/v2.12.0/Thinking.Space-2.12.0-arm64.dmg)
- macOS 12 or later (Intel): [Thinking Space 2.12.0 x64 DMG](https://github.com/anuragrpatil23/Thinking-Space/releases/download/v2.12.0/Thinking.Space-2.12.0-x64.dmg)
- Windows (x64): [Thinking Space 2.12.0 x64 Setup](https://github.com/anuragrpatil23/Thinking-Space/releases/download/v2.12.0/Thinking.Space.Setup.2.12.0-x64.exe)
- In your browser: [the web app](https://anuragrpatil23.github.io/Thinking-Space/) (use it in your browser: no install, no AI)
- The first time you open a Mac download, macOS stops it: open System Settings, Privacy & Security, and click Open Anyway.
- iPhone and iPad: not in the App Store yet. [Build it from your own copy](docs/workflows/build-ios.md) with Xcode, on a Mac.
- Everything else: [GitHub Releases](https://github.com/anuragrpatil23/Thinking-Space/releases)

The download is the app as it comes. To add tabs or change it, [set up your own copy](#set-up-your-own-copy).

<details>
<summary>Setting it up by hand</summary>

You need [Node.js](https://nodejs.org/) 22 or newer. The Mac app needs macOS 12 (Monterey) or later.

```bash
git clone https://github.com/anuragrpatil23/Thinking-Space.git
cd Thinking-Space
./build.sh install   # install everything
./build.sh dev       # the app at http://localhost:5173
```

| Command | What it does |
|---|---|
| `./build.sh dev` | start the dev server |
| `./build.sh mac` / `win` / `linux` | package an installer |
| `./build.sh ios` | build for iOS and open Xcode |
| `cd frontend && npm run check` | type checks, lint and tests in one command |

</details>

## How it's built

Your notes are Markdown files with a few lines of metadata at the top. There's no database, and no server of ours: nothing you write goes through one. The app keeps a cache so it's fast, and it can always rebuild that cache from your files.

The app can only touch the folder you chose. The part that shows your notes is sandboxed, and every file operation goes through a guarded process. On a Mac it asks for permission to that one folder.

The code is laid out so an agent can find its way around. There's [one guide for each kind of job](docs/workflows/README.md) and [a short file for each area](docs/reference/blocks/README.md) on why the code is the way it is. Checks fail when the docs and the code stop matching. Tabs are built from [one shared kit](docs/personal-tabs/README.md), so they look and behave like the rest of the app.

It uses React, TypeScript and Vite, Electron on the desktop, Capacitor on iOS, CodeMirror for editing and Excalidraw for drawing.

## Contributing

This is for changing the app for everyone. For something only you want, build a [personal tab](#set-up-your-own-copy) instead; that needs no fork.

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
