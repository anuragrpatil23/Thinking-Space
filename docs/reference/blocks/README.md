# Key blocks

Why a part of the code is shaped the way it is: the decisions that are not obvious from
reading it, and the rules each one learned the hard way. One file per area. Open the one for
the area you are about to touch; do not read them all.

For where code lives, see [CODEBASE-GUIDE.md](../../CODEBASE-GUIDE.md). For rules that must
never regress, see the contracts in `CLAUDE.md`.

| File | Open when |
|---|---|
| [ai-activity.md](ai-activity.md) | touching the AI-activity caches, session telemetry, the trend and project rows, or the session digests |
| [ai-cost.md](ai-cost.md) | touching the price table or how tokens are turned into dollars |
| [ai-plan-usage.md](ai-plan-usage.md) | touching the vault mirror of AI usage, the share of a plan limit, usage history, or the status-line connection |
| [app-shell-and-navigation.md](app-shell-and-navigation.md) | touching the nav rail, the explorer header, back and forward, link opening, slide-over sheets, or the "a model is working" mark |
| [capabilities-and-extensions.md](capabilities-and-extensions.md) | touching the capability registry or router, or the EPIC-3 extension platform blocks |
| [electron-main.md](electron-main.md) | touching profiles, the vault path guard, live source mode, vault-write prefs, or the update notice for custom builds |
| [epub-reader.md](epub-reader.md) | touching EPUB page turns, live slots, or the vendored reader |
| [intelligence.md](intelligence.md) | adding or changing an internal AI task, the local engine, its cache, or the incognito Claude CLI provider |
| [notes-and-editor.md](notes-and-editor.md) | touching post-its, the New Note composer, or text selection in the rich editor |
| [pdf-reader.md](pdf-reader.md) | touching how PDF pages are laid out, rastered, themed, zoomed, or how their links and header work |
| [reading-attention.md](reading-attention.md) | touching how the app decides what the person is reading or working on, and for how long |
| [reading-marks-ink-and-position.md](reading-marks-ink-and-position.md) | touching highlights, Apple Pencil capture, PDF annotations, or where a reader resumes |
| [rss-feeds.md](rss-feeds.md) | touching the feed store, article state, the merged views, or scroll position in the RSS reader |
| [vault-sync-search-and-graph.md](vault-sync-search-and-graph.md) | touching the YAML note block, the Dexie cache, vault sync, vault search, find-in-note, the vault graph, or linked code folders |

Other deep references sit beside this folder: the model-diagram engine, method diagrams, the
training picture, the `thinkspc` CLI and the ship ritual ([docs index](../../README.md)).

## Adding to these

Write the explanation in the file for its area, as a bullet that starts with the file path. A
new area gets a new file, with a first line like the others (`**Open when:** …`), and a row
here. A test fails if a file is missing from this table or grows past 16k characters: split it
by area before it gets there.
