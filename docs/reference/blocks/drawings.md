# Drawings: the kit, the commands, the checker

Part of the [key blocks reference](README.md). **Open when:** touching the drawing kit, `thinkspc drawing new / check / build`, or how a page tells the app what is in it.

A drawing is a free-form 3D HTML page, made by an agent working in a vault. This repo holds only what serves it. The author's guide is the skill `frontend/src/skills/drawings/SKILL.md` (`thinkspc skill get --name drawings`); change it with the code. Short names ending in `Block` are in `frontend/src/services/lego_blocks/units/` unless a folder is given.

**The rule everything is tested against: do not limit the author.** Any page is accepted, every kit part is optional, and the checker reports without blocking.

**How a person asks for one:** "Make a 3D drawing of how <thing> works, for <subject>. Use the shared components." The session reads the guide (`thinkspc skill get --name drawings`); the guide does the rest.

| Part | Where |
|---|---|
| the kit: steps, frames, taps, size, handshake | `drawingKitBlock` |
| its parts | `drawingKitCameraBlock`, `drawingKitLabelsBlock`, `drawingKitShapesBlock`, `drawingKitStageBlock` |
| the kit as one script, `window.kit` | `integrations/drawingKitEntryBlock.ts`, bundled by `scripts/bundle-cli.mjs` into the CLI |
| packing a page into one file | `drawingPackBlock` (pure) |
| npm files, fetched, checked and kept | `integrations/npmPackageCacheBlock.ts` |
| what counts as a fault, and the report | `drawingCheckBlock` (pure, plus the scripts that run in the page) |
| a headless Chrome | `integrations/headlessChromeBlock.ts` |
| the three commands | `integrations/drawingToolsBlock.ts`, through `drawingCapabilityBlock` |
| components: `kit.component`, and the commands `components`, `add`, `update`, `share` | `drawingKitComponentsBlock` (in the page), `drawingComponentsBlock` (files and tags, pure), `integrations/drawingComponentToolsBlock.ts` (disk) |

## Decisions

- **The kit holds no three.js and the bundler refuses one.** The page passes its own in. The kit is checked on 0.128, 0.160 and the newest, so it uses only what all of them have. `drawingLocalBoxBlock` exists because old versions measure only the first instance of an InstancedMesh.
- **A copy of the kit sits beside each page** and is not minified. A rebuild then keeps the page as it was, and the author may change their copy. `build --kit latest` replaces it.
- **The kit's styles are in a CSS layer**, so any rule of the page wins without a fight over specificity.
- **Label placement is the model engine's** (`modelDiagramLabelsBlock`), one copy. The kit adds the stage's edges and its own bar as walls, and eases a label to a new place.
- **The page's own things over the stage** (`kit.drawing({ avoid })`, 2026-12-18, from the battery drawing): page elements are walls for labels and also take a band of the stage out of every camera fit (`drawingFreeInsetsBlock`: each wall takes the edge band that costs the least). A page that names none is fitted with the same arithmetic as before. The kit writes the free part to `data-drawing-free` on its stage, and `check --cover` crops to it, so a cover is the drawing without the bar, header or panel; a page built with an older kit has no such attribute and is pictured as before.
- **Adopting a finished page** (`thinkspc drawing adopt`, 2026-12-19, for the fifteen older 3D pages): the page is copied letter for letter to `.html-parts/<name>/<name>.html` (the files beside it that it uses first, the page last, each whole or not at all: a source that is there is trusted and built over the finished page) and nothing else is written, so check and build treat it as any drawing and build packs its CDN libraries at the versions it names. The decision rests on a dry pack: `packDrawingBlock` returns `outside`, every address it left as it was, and adopt refuses on any of them (Google Fonts aside: offline the page takes its next font) and on addresses written in its scripts (`drawingRuntimeAddressesBlock`), since a fetch at run time cannot be packed. A source that names files it no longer holds gets them back from the finished page, script for script (`drawingRecoverScriptsBlock`), and refuses if the two do not line up. Proved on copies with a fixed clock and fixed random numbers: the original online and the packed page offline give the same pixels.
- **Covers of pages that announce nothing** (2026-12-19): `--cover` is a short plan (`drawingCoverPlanBlock`: steps, times, `press <label> xN`, in order). A step number on a page with no moments counts only if `#step=N` changes the picture; otherwise the report says no cover was written and how to say where it is. `--hide` hides by `visibility`, so the layout under it does not move.
- **Details beside the drawing** (2026-12-19, Anurag's design: the side panel cleans the page to the drawing): the page gives its words as data on the handshake (`drawingDetailsBlock`: `detail` per moment, `details.things`, `details.sections`, `shown`) and does not lay them out. In the desktop app `LiveHtmlPageBlock` puts `DrawingDetailsPaneBlock` in a `ResizablePaneBlock` beside the webview, so the webview narrows and the page refits by its own resize; it tells the page `hostDetails(true)` so the kit's panel stays away. In a file or the web app's frame the kit draws the same data itself (`drawingKitDetailsBlock`, also `kit.panel()` for a page that writes its own handshake), with a small Markdown reader built on `textContent`, and adds its open panel to the stage's walls. One source for the text. Proved on a copy of the gene page by hand: its own STOPS and WORDS became `window.drawing.details`; the kit script has to come before the page's own scripts, because build puts `data.json` before the last plain `<script>`.
- **kit.answers' line and probe** (2026-12-19): the line is placed by a `:where()` stylesheet put first in `<head>`, so any rule of the page wins without `!important`. The kit lists its live sources on `window.__drawingLiveSources`; check folds every request under them into one note.
- **Modules are packed without a bundler.** The installed `thinkspc` has no `node_modules`. Each module travels as plain text in the page, and a small script gives each a `blob:` address and adds one import map. So a module runs exactly as npm published it. Classic scripts are put where they stood; a page written for the vault's old `build.py` comes out byte for byte the same.
- **A library's version is in the page's source**, as an ordinary import map of jsDelivr links. `build` reads the same files from npm's package, checks its sha512 and keeps it in `~/.thinking-space/cache/npm`. The request carries a name and a version.
- **`window.drawing = { moments, now, go, setTheme }`**, all optional. A step is one kind of moment, because some pages have views or a timeline instead. Moments count from 1.
- **The tools live only in the command line.** `capabilityRunner.ts` registers them in a port; in the app, and so for an extension, the port is empty and the call is refused.
- **20 MB is the most a drawing may put in the vault** (Anurag, 2026-12-18), because the vault syncs to every device. `build` writes a larger page to Downloads and says why. It never drops anything by itself.

- **A label never stays under a button** (2026-12-22): the stage's edges and the page's own elements are `hard` walls (`ModelDiagramLabelWallBlock`). With no clear ground near, a label that may move used to be put back where it was, under the buttons. Now it lies on the drawing, or goes a long way with its line back. The engine passes no hard wall, so its placement is unchanged. A label the page marks `crowded: 'stay'` never moves, so a page full of them piles up when narrow; that is the page's to fix.
- **One placer for the kit and the model engine** (`modelDiagramLabelsBlock`). The kit's `crowded: 'row'` is a mode only the kit uses: a short step sideways costs less than a small step up or down, and a whole line most, then it falls back to the nudge. The engine never asks for it, so its pictures and scene hashes stay as they are.

## Components

The drawing kit's shared components, and why they are shaped as they are: [drawing-kit-components.md](drawing-kit-components.md).

## The checker

What `thinkspc drawing check` looks at and why: [drawing-check.md](drawing-check.md). What moving the older pages onto the kit taught it and the kit is there too.

## kit.model: a model as a part of a drawing

- **One object maker, two owners.** `modelDiagramObjectsBlock` makes the tiles, slabs, rods, lines and circles with the THREE it is given. The app's renderer owns its canvas around it; `kit.model` (`drawingModelBlock`) puts the same objects in a page's scene. Colours are set from numbers, never from colour text, so three.js r152 and later do not turn them linear a second time. Tested on 0.128, 0.150, 0.160 and 0.187.
- **The model part is its own script** (`drawingModelEntryBlock`, about 150 KB minified, with the layout engine). Build puts it in only a page that calls `kit.model` or `kit.modelNumbers`, with one JSON script per model before the page's first script. The kit itself stays small and three-free.
- **Build packs what the page names, written out** (`drawingModelCallsBlock`): the expanded spec, each named input's values file as text, and `weights.json`. A call with no input gets the model's first. The page parses them with the app's own format checks, so its numbers are the files' numbers.
- **The command line finds a model where the app does.** `modelDiagramsOrch` and `diagramDataSourceOrch` are public for this. A model's data in a code repo is read through `drawingCodeReposBlock`: the app's own list of linked folders (`linked-folders.json` in its data folder, never written; `THINKSPC_LINKED_FOLDERS` names another) and the main process's own readers, so the linked-code rules hold.

## kit.answers: live and recorded answers

- **One question, three sources, in a fixed order** (`drawingAnswersBlock`): the model inside the page, a server the person already runs, the recorded answers. The page is told which. With none of them, the error names the command and the recorded inputs; nothing is made up.
- **No timer.** The server is looked for when the page opens, when it is shown again, and when an ask fails; when it has gone, ask falls back to the recordings and says so (docs/contracts/ENERGY.md).
- **Recording is part of build** (`drawingRecordBlock`). It opens the packed page in headless Chrome and lets the page ask its own live source, so the kit never knows a server's protocol. Only inputs missing from `<name>.answers.gz` are asked. The container is a small header (the source, model, weights, date, what was lost) and the bytes, gzipped, and travels in the page as base64.
- **A file page cannot read a server on this computer** unless the server allows it. While recording, and only for the address the page names, build's own Chrome adds that permission header. The app's rules are not touched.
- The scanner (1 MB an answer as float32) came to about 0.5 MB an answer with its numbers stored as 16-bit floats and gzipped. A neuron's brightness moves by under half a step in 255.

## What a page may reach on this computer (4c)

- **Opened from a file:** a page asks a server on 127.0.0.1 with `Origin: null`, and reads the answer only when the server allows that origin (tested in Chrome: GET and a JSON POST, `127.0.0.1` and `localhost`; no further private-network step was asked for). The guide gives a server pattern that allows `null` and the desktop page origin only, never `*`.
- **In the desktop app:** a page is served from `ltm-app://page-<hash of its folder>`, one origin per folder, and nothing in its partition filters requests; a server allowing that origin can be read. Seen only in code: check in the desktop app.
- **In the web build:** the page is a sandboxed blob frame and inherits the app's `connect-src 'self' data: blob:`, so it reaches nothing on the computer and uses its recorded answers. That is not loosened for drawings.

## kit.transformer: the model inside the page

- **A plain transformer in JavaScript** (`transformerRunBlock`): float32, one sequence, a key/value cache for greedy answers, and every inner number on request (neurons after GELU, each head's output and what it adds, attention, the stream, the per-layer readout). Checked against PyTorch on a tiny model saved by Learn-AI's own `model.py` (`tests/fixtures/transformer`). Plain JavaScript was measured first and is enough for the 30M model: about 0.7 s a question.
- **In a worker** (`drawingTransformerWorkerBlock`, started from text by `drawingTransformerEntryBlock`), so drawing goes on: the scanner copy kept 58 frames a second while answering, its longest pause 90 ms.
- **The checkpoint is read as data** (`torchCheckpointBlock`): the zip, then a pickle reader that knows plain values, OrderedDict and the tensor rebuild and refuses every other class by name. Nothing in the file runs.
- **Weights never go in the vault.** `build --standalone` reads them from the linked code folder through the same path check as every linked read (`drawingCodeReposBlock`), packs them as 16-bit floats (`drawingWeightsBlock`, with the checkpoint's sha256) and writes the page outside the vault. In the app, the page is given them after the person allows it (next point).
- **In the desktop app, after a yes** (`useDrawingWeightsBlock`, `drawingWeightsAskBlock`, approved by Anurag 2026-12-18). The app reads `kit.transformer({ name, weights: '<repo>:<path>' })` from the page's HTML, finds the linked code folder by name and checks the file exists (`stat`, no read). It then shows its own bar above the page (`DrawingWeightsAskBlock`) naming the file and the folder. On a yes, main reads the checkpoint (`linkedFolders:codeReadWeights`: `.pt` or `.safetensors`, at most 512 MB), the app reads it as data, packs the float tensors as for `--standalone`, and hands them to the page in 3 MB slices through `window.__drawingWeightsIn`; the kit starts its worker and `kit.answers` looks again. The answer is kept per drawing and file; a changed page, a changed script it names in its folder, or a changed file asks again; weights go only while the webview shows that page; a no leaves the page on its server or recordings. The rule is in `docs/contracts/SECURITY.md`. Web and iPad: not offered.

## In the app: one live page, and the handshake

- **`LiveHtmlPageBlock` is the one way the app shows a vault HTML page that runs.** The file view (`HtmlDocumentBlock`) and the Textbooks tab both use it. Desktop: a webview in its own partition, served from the page's folder, or a `data:` copy when no folder can be served. Web: a blob frame with `sandbox="allow-scripts allow-forms allow-popups"`, never the app's origin.
- **The handshake is optional and checked as data** (`drawingHandshakeBlock`). Only a page that names `window.drawing` or `kit.drawing(` is given a start address (`#step=n&theme=`). The app sends a script built only from a theme in its list and a whole step; the desktop runs it with `executeJavaScript`, the web frame gets it by `postMessage` through a small bridge added to the shown copy. What the page sends back is parsed by `parseDrawingReportBlock`: a string under 32 KB, a step within its moments, at most 200 names cut to 80 characters, shown as text. Anything else is dropped whole. A message from any window but the page's own frame is ignored. The rule is in `docs/contracts/SECURITY.md`.
- **A page may ask its tab for a topic, or a placed `.html` page, by name** (`pageTopicRequestBlock`, `usePageTopicRequestBlock`): heard only where the owner gives `onOpenTopic`, which only the Textbooks tab does, also for a page it opens full size (`PageTopicContext`). The rule is in SECURITY.md.
- **Steps count from 1 in the app too.** The desktop waits for the page's next moment with a long wait script, not a timer.
- Only the desktop app shows the webview path, the served folder and `executeJavaScript`. The browser build shows the frame path; `tests/drawingHandshake.test.tsx` checks both the parsing and the frame.
