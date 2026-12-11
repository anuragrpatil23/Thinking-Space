# Model-diagram engine: working notes

The 3D engine that draws any model written in the model-diagram format: a `<model>.model.yaml` spec, a `values/<input>.json` per input, and one `weights.json` per model. Started 2026-11-26. All paths below are under `frontend/` (`src/` for code). The engine is part of the public app; what reads a particular vault and places a drawing in a chapter lives with the extension that uses it.

## What exists

| File | Holds |
|---|---|
| `services/lego_blocks/units/modelDiagramFormatBlock.ts` | The format's parser and checker: refuses an unknown kind, a missing tensor, a shape that does not follow. |
| `services/lego_blocks/units/modelDiagramExportBlock.ts` | Packages a model as one self-contained HTML page. |
| `services/lego_blocks/integrations/modelDiagramEngineBundleBlock.ts`, `modelDiagramEnginePlugin.ts` | The engine as one script (the mount with three.js), built by the app's own Vite build as the module `virtual:model-diagram-engine`, behind a dynamic import. |
| `services/lego_blocks/units/modelDiagramLayoutBlock.ts` | Pure: a checked spec, optional values and the state (step in focus, row, column) go in; a 3D scene comes out as plain data. Every placement rule is here. |
| `services/lego_blocks/units/modelDiagramLabelsBlock.ts` | Pure: which labels stay put, which slide a line, which give way, in screen space. |
| `services/lego_blocks/units/modelDiagramTextsBlock.ts` | The standard words for each kind of part (chip, circle sign, explanation). |
| `services/lego_blocks/units/modelDiagramFontsBlock.ts` | IBM Plex as data URIs (generated). |
| `services/lego_blocks/units/modelDiagramStyleBlock.ts` | The stylesheet as one string, scoped under `.mdg`, light and dark tokens. |
| `services/lego_blocks/integrations/modelDiagramRendererBlock.ts` | three.js: draws a scene, flies, picks, places labels. Decides nothing about placement. |
| `services/lego_blocks/integrations/modelDiagramMountBlock.ts` | Framework-free `mountModelDiagram(el, props)`: strip, stage, buttons, cards. The export bundles this file. |
| `components/lego_blocks/integrations/ModelDiagramBlock.tsx` | Thin React shell; loads the mount on demand so three.js stays out of the startup bundle. |
| `tests/modelDiagramLayoutBlock.test.ts`, `tests/modelDiagramLabelsBlock.test.ts` | Unit tests. Fixture: `tests/fixtures/model-diagram-engine/` (a hand-written GPT-2 spec, values taken from the reference page). |
| `scripts/model-diagram-check.mjs` | Headless Chrome, no test framework: a screenshot of every step in light and dark, label overlaps, and the performance numbers. With `--ref` it shoots the reference page at the same steps. |
| `scripts/model-diagram-diff.py` | Image-by-image diff of those screenshots (needs Pillow). |

Public repo hook: `three@0.128.0` and `@types/three@0.128.0` in `frontend/package.json`, pinned.

## Decisions

- **The look is the reference page's.** A hand-built page, `gpt-with-sparse-network.html`, is the standard. The renderer keeps its camera and materials, and three.js is pinned to r128, the version that page carries: newer three shades the same scene differently. Two departures since 2026-12-11, for depth: colours go to the GPU linear and come out sRGB, with the lights rebalanced so faces turned from the light fall to about four-fifths of their colour (no tone curve: it greyed the data's colours); and a soft ground shadow, rendered once per scene into a texture and shown as one plane, so it costs nothing per frame (ENERGY). A `--ref` diff against the reference page now shows that shading and that shadow; the layout should still match. The layout's constants (12 between bars, 30 between rows, where a branch sits above the stream) are that page's hand-placed numbers made into rules.
- **One op, several stops.** An `attention` op opens into Query, Key, Value, Similarity, Attention weights, Mix, Output layer; an `mlp` op into two. The component's `step` is the spec's step; the stop inside it is `part`.
- **Values by fixed names.** Inner tensors are looked up in `values.slices` as `<op>.q`, `.k`, `.v`, `.scores`, `.weights`, `.mixed`, `<mlp>.pre`, `.act`; weights as `<op>.<part>.weight` / `.bias` (`[out][in]`), a norm's as `<op>.weight` / `.bias`; a position table's picked rows as `<op>.rows`; the most likely tokens as `<unembed>.top`, `<output>.top`, `<unembed>.top.weight`. Optional extras read if present: `token_ids`, `labels`, `row_stats`. Without values the structure is drawn with flat tiles.
- **Columns drawn on a log scale**: every doubling of a row's true size adds four columns (768 draws 8, 3,072 draws 16), capped at 32. The true size is under every bar.
- **Labels.** What belongs to the step in focus always shows where the layout put it. Of the always-on labels, a step's title slides a line to find room and never hides; rulers and region names give way.
- **Batched drawing.** Every tile in the scene is one InstancedMesh; rods one per opacity; slab edges and thin lines one line set with per-vertex alpha. A frame is drawn only while something moves.
- **Values load after the first frame**, never before it.
- **Fonts.** IBM Plex Sans and Mono travel inside the engine as data URIs (`modelDiagramFontsBlock.ts`, generated from the @fontsource packages, OFL), so neither the app nor an exported page makes an outside request.

- **Towers are lanes.** An op that reads only an input (`patchify`, `embed`) starts a tower, laid out from its own origin to the right of the last one, so a vision-language model reads as regions: VISION TOWER, HAND-OVER (four or more steps after a tower's blocks, on a row of their own), LANGUAGE MODEL. A `join` of two towers gets an orange line from the other tower's last bar.
- **A row per branch.** A branch that is long, or is followed by another branch of the same block, hands the stream to a new row; every new block starts a row. A row whose branch is attention sits 44 below a row that is not, otherwise 30. Each kind of block is drawn once, its repeats as ghosts ("23 more running-memory blocks").
- **Memory** is one stop with its state drawn as a block of fixed size over the unit, with the state's true shape written on it.
- **Next-word passes.** With `prompt_tokens` and `top_by_pass` in the values, pass k draws the first prompt + k rows; the bar above the strip has Write the next word, Start over and Show what the new token touches.
- **Weights** come from the model's `weights.json`, merged into each input's values by the Textbooks side before the engine sees them (the check script does the same merge).
- **Rulers** are to one scale up to 3,072 and broken ("not to scale") above it, so no ruler is longer than 12.

## Not done

- Heads as a stack in depth with a head picker (the values carry all heads in `attention[op]`); attention drawn for head 1 only.
- A batch slider: the batch is drawn as slabs behind each bar, but only the first example's numbers are read.
- A click on a block opening its attention map or slice in a panel; the picture's tokens tinted among the words (`values.picture`); row names for chosen rows in square attention grids (`attention_row_ids`).
- The memory and the gated parts (`.gate`, `.write`, `.fade`, a gated MLP's `.up`) opened into their own stops.
- One label overlap is left in Qwen (step 31, a bar's name against the weights table's title).

## How to check

```
node scripts/model-diagram-check.mjs --ref "<path to>/gpt-with-sparse-network.html"
python3 scripts/model-diagram-diff.py
```
Screenshots and `report.json` land in `frontend/tests/.model-diagram-check/<name>/` (not committed).

## Second pass on Qwen (2026-11-26)

- Titles never overlap: a title moves whole lines, then half its width sideways, then shrinks to its number; a thin leader joins a moved title to its step. A model with more than 24 steps sets titles on one line (`scene.dense`).
- The legend comes from the model's axes (`scene.legend`); one tower keeps the reference's B, T, C lines.
- A memory op opens into six steps (read key, write key, what to write, fade then write, read scale and gate, output layer). Its state is a bank of small squares, one per head, the first 2 x 2 numbers of each from `<op>.state`.
- A gated MLP opens into four steps (gate layer, up layer, bend then multiply, layer down); gated attention gets a Gate step.
- Attention grids stand in a stack of heads; `state.head` picks the one in front (Previous head / Next head in the bar). A head with no saved map shows its last row from `attention_last_row`. A causal mask draws its stepped edge; an unmasked op draws none.
- Rows that are the picture's tokens (`values.picture.first_row..last_row`) are tinted orange and named "picture N".
- The engine reads `picture`, `attention_last_row`, `attention_last_row_every` and an op's `act` when present. The parser does not pass them on yet, so in the app those three show only after it does; the check script feeds the raw file.
- The check counts two labels as overlapping at more than 1 px each way (row names and table indices: 6 px down, as their line boxes touch on the reference too). `--steps`, `--themes`, `--quick` shorten a run.
- A click on a bar opens its saved numbers as a table under the drawing (`state.open`, `scene.open`); an attention grid opens as its map, tinted by weight. Close puts it away.
- When a values file holds a batch (a slice's `rows` is one block per example), a slider picks the example (`state.example`, `scene.examples`). No model's files hold one yet, so the slider has only been exercised by the unit test.
- Measured in the running app (Chrome, 120 Hz, 2x pixels, 2026-11-26): Qwen through all 55 steps, 8.7 ms average frame, 9.3 ms at the 95th percentile.
- **Full screen.** A "Full screen" button beside the zoom buttons lays the drawing over the whole window, as the app's own focus modes do (Escape leaves it). It does not use the display's full screen: that was tried and read as a different mode from the rest of the app. In full screen the strip is one scrolling line, the drawing takes the rest, and the words (the step's explanation, the weights, an opened table, the legend) wait in a side panel: a click on a block or a step's title brings it up, "Notes" toggles it, "Close" puts it away. The words live in one wrapper (`.side`) that is invisible to layout outside full screen.
- In dev, a change to an engine file drops the built single-file script, so an export after a page reload carries the new engine.
- **Labels keep off the drawing.** The renderer hands the placer the bars and circles as rectangles on screen (`walls`). A caption or title that can move finds a spot clear of labels and of the drawing; if there is none it settles for clear of labels. Fixed labels (a number beside its line) belong to the drawing and ignore the walls.
- **A step's numbers are spaced for the stage there is.** The mount passes the stage's size (`state.stage`, to 5 px) and lays the focused step out again when it changes; before, the spacing assumed a 785 px stage and the numbers ran into each other in a smaller window.
- **Row names thin out like axis ticks.** Row names and column numbers that cannot all fit are dropped in between (`thin`); the row in use always shows (`keep`).
- **The first step shows what goes in.** A tower that opens with a patch layer draws the picture's patches (the `pixels` slice) as a bar before it, and the step as the linear layer it is.
- The check takes `--size W,H` for a smaller window, and shoots the full-screen layouts.
- **The step in focus takes the room it needs.** Its numbers, table of weights and written-out sum can reach into where a neighbouring step's working part is drawn (Query over Key and Value). Inside that room (`focusBox`) a neighbour keeps its bar and gives up its circle, box, fan of lines and title.
- **Two looks.** `appearance: 'page'` (the default, and what an exported page uses) is the hand-built reference's look. `appearance: 'app'`, which `ModelDiagramBlock` passes, makes it part of the app: the app's own colours and type (the engine's tokens point at `--background`, `--card`, `--foreground`, `--border`, `--primary`), no frame round the drawing, the steps as a navigator (below), controls floating over the drawing, the legend with the words, and a taller stage. The renderer reads each colour token as the browser resolves it, so a token may point at the host's variables.
- **Keys.** With the drawing clicked or in full screen: left and right arrows step through the model, F toggles full screen, Escape leaves it.
- **The app look's navigator.** The step in focus is named large, with its number, arrows either side and its section at the right. Under it every step is a dot on a track, grouped by section: done steps filled, the current one large; a dot shows its name on hover and goes there on click. The step's name opens the full list. A scrolling rail and section tabs were both tried and rejected (2026-11-26). The old strip stays in the page for the standalone look and is hidden in the app.
- **Captions sit on top of what they label.** A bar's or table's caption is anchored by its bottom edge (`anchor: 'bottom'`) and grows upward, so it cannot hang down into the bar when the drawing is small.
- **Light or dark in the app** follows the page's real background colour, not the system setting.
- **No box in the app.** Taking the border off was not enough: the drawing was still cut at the text column's edges. In the app look the stage is widened to the page area it scrolls in (the nearest scrolling ancestor; negative margin, set by the mount and kept on resize) and its left and right edges fade out with a mask instead of cutting. Full screen clears both.

## Training runs

A training run is drawn by this engine too: the mount takes a `training` prop, and `trainingDiagramLayoutBlock.ts` lays out the loop with the model as one box that opens into its own steps. For that the engine gained: a stop's `label` and `sub` (steps inside a part), a sprite's `s` (size), the state's `feedback: false` (no "runs again" line), and the label class `sl` (the slopes' red). Its own notes: [TRAINING-PICTURE.md](TRAINING-PICTURE.md).

## Towards a general engine: a model is a part (started 2026-12-09)

Anurag, 2026-12-09: every drawn model should become a building block for later models, take general inputs, and data should be drawn on the model rather than in charts beside it. Four pieces, in the order they were started:

1. **Addresses and overlays** (`modelDiagramLayoutBlock.ts`, done). `modelDiagramAnchorsBlock(scene)` lists where every op and tensor of a laid-out scene stands, by the model file's own ids; it reads the scene's own places, so it works on a scene that was moved or shrunk. `paintModelDiagramOverlayBlock(scene, anchors, overlay, k)` draws one column per number over the part it is addressed to, and returns the addresses it could not find so nothing is dropped silently. The training picture uses both to draw each weight table's slope size (red) and change size (blue) on the model's own parts. The model drawing shows one block for all the repeated ones, so one block's tables are shown at a time; a click on a column of the size charts picks its block (`sel['train.block']`). The charts stay as the second view of the same numbers.
2. **A run names its tables its own way.** `trainingTableAddressBlock(table, spec)` matches `blocks.2.up.weight` to the model file's `mlp` op. It is a stopgap: a run that wrote each table's op id would need no matching.
3. **Any saved input can be followed.** A click on a piece of the saved batch sets `sel['train.pick']` (window x 100000 + position) and `trainingFocusAtBlock` makes that position the one the picture follows. Only the run's chosen positions have every share saved; any other has the right piece's share and the 16 most likely, so its guess is marked `partial` and the card says so.
4. **A model can call a model** (`modelDiagramComposeBlock.ts`, in progress by a worker session) and **data can live outside the vault** (personal repo, `diagramDataSourceOrch.ts`). A model or run folder is read from the vault, or from a linked code folder when the folder's own page (the one named after the folder) carries the line sfresearch pages already use, `code: "<repo>:<path inside the repo>"`. The repo is found by name among the linked code folders, so no machine path or folder id is written in the vault; inside the app the address is `@linked-code/<folder id>/<path>`. A linked folder cannot serve binary, so the piece table is also written as `input_table/<step>.json` (`rows`, `columns`, `dtype`, `base64`). A folder on disk is read by the desktop app only; the web build and the iPad read a linked folder only when it is a GitHub repo holding the data.

5. **A used model is a box that opens** (`drawModelDiagramPartsBlock`, done). When a spec carries `parts` (set by expansion), each part is drawn as a glass box around the steps it holds: closed, it keeps its machinery and loses its steps' words under one name; with a step inside it in focus it is open, with only its outline left. The box is the same one the training picture puts round its model (`modelDiagramPartBoxBlock`).
6. **A run can say where its tables belong.** A table entry with `op` and `block` is placed by those; the name match of item 2 is only the fallback for runs that do not write them.

Not done: the layout is still one planner for one stream, laid out flat and boxed afterwards. A part does not yet have ports of its own or a layout of its own, so a used model cannot be placed freely (side by side with another tower, say) beyond what the flat planner already does. The training picture's loop is still its own layout file and not a model file that uses the model.

## A model can call a model

Added 2026-12-09. A model file can use another model file, so a model drawn once is a part for later ones. The code is `modelDiagramFormatBlock.ts` (reading, checking, writing) and `modelDiagramComposeBlock.ts` (expanding and factoring), both pure; `modelDiagramsOrch.ts` in the personal repo reads the used models.

**What a use adds that a block does not.** A block (`blocks`, with `repeat` and `pattern`) says "these ops of this file run N times". Its ops are written in the same file, so a second model with the same block writes them again. A use names ops that live in another file, sets that file's sizes, and binds its own tensors to that file's ports. A repeated use is expanded into the same block form the format already has, so the layout sees nothing new.

**The format additions.** All optional; a file without them reads exactly as before.

- `params:` the axes a caller may set. Left out: every axis.
- `inputs:` the tensors that come in from outside. Left out: what the ops of kind `input` give out.
- `outputs:` the tensors handed back to a caller. Left out: what the last op (or use) in the file gives out.
- An op of `kind: use`, written among the ops where it runs:
  - `model:` the used model, by name (found through the model index, as `?model=` finds one) or by its spec path;
  - `with:` a mapping from the used model's axes to a size or to one of this model's axes;
  - `in:` this model's tensors bound to the used model's inputs, in order;
  - `out:` this model's tensors that stand for the used model's outputs, in order;
  - `repeat:` and `pattern:`, as on a block; `name:` and `note:`, as on an op.

`parseModelSpecBlock` keeps uses apart from the drawn ops, in `spec.uses`, each with `at` (how many drawn ops come before it). `modelSpecSignatureBlock(spec)` gives params, inputs and outputs with the defaults filled in. `serializeModelSpecBlock(spec, header)` writes a spec as `.model.yaml` text that the parser reads back to the same object.

**What expansion does.** `expandModelSpecBlock(spec, resolve, maxDepth = 8)` returns a flat spec, with `parts`, or named problems. A spec with no use comes back as the same object.

- The used model's ops stand where the use stood, each id with `<use id>/` in front; a use inside a use gives `<outer>/<inner>/...`. Its `input` ops are dropped.
- Its inputs become the caller's `in` tensors and its outputs the caller's `out` tensors. Every other tensor is the use's own, `<use id>/<tensor id>`, listed after the caller's.
- Axes: an axis set by `with` to a caller axis takes that axis's name; set to a size, it becomes `<use id>/<axis>` with that size; not set, it is shared with the caller when name and size both agree, and otherwise becomes `<use id>/<axis>` at its own size.
- `repeat` above 1 becomes a block with the use's id, name and pattern, holding the expanded ops. A used model that has blocks of its own cannot be repeated this way, since a block cannot hold a block.
- Steps: the used model's steps take the place of the caller's step that names the use, whose sentence is kept in `parts[].text`. For a repeated use the caller's step stays, after the block's own steps, where the generator writes a block's sentence. With no caller step naming the use, its steps go just before the first caller step about a later op.
- Stream: the used model's `stream` takes its place in the caller's line (`stream`, or a tower's line in `streams`) when both its ends are on that line.
- The kinds' shape rules (`checkModelSpecShapesBlock`, the same ones the parser runs) are run again on the flat spec, so a size set by `with` that breaks a shape inside the used model is named.
- `parts` (also set on the flat spec as `spec.parts`, never read from a file) has one entry per use, nested ones included: `id`, `model`, `name`, `text`, `repeat`, the expanded `ops`, and the use's own `tensors`.

**The named problems**, each at `ops <use id>` (inside a used model: `ops <outer> > ops <inner>`): the model is not found; a model uses itself (the chain is written out); models are used more than `maxDepth` deep; the count of inputs or of outputs disagrees; a port's shape disagrees (both shapes are written out); `with` sets an axis the used model does not have, or does not list in `params`; an `input` op of the used model gives out a tensor that is not one of its inputs; an op of the used model gives out one of its inputs; nothing gives out one of its outputs; a tensor is both an input and an output; a repeated use of a model with blocks of its own; a repeated use whose inputs and outputs differ in count or shape; a shape rule broken after expansion.

**In the app.** `loadModelDiagramOrch` expands a spec that has uses before handing it on. It first reads every used model, and every model those use, through `resolveModelOrch` and `diagramDataSourceOrch`, each once and at most 8 deep, since expansion reads nothing. `spec` is then the flat spec and `parts` is set. A problem gives `spec: null` and the named problems, which the page shows; a model is never half drawn. A used model whose own file does not connect is named as `the used model <name> > <where>`.

**Parts are made by factoring a generated model.** `factorModelBlockBlock(spec, blockId, partName)` is the inverse of expansion: it cuts one block out as a model of its own (`part`: the block's ops, tensors and steps, one `input` op, its axes as `params`, what it reads from outside as `inputs`, what it hands on as `outputs`) and returns the original with that block as one use of it (`caller`, same repeat and pattern). What it hands on is what ops outside the block read; when none does (the next op reads "the stream after all the blocks"), it is what the block's last op gives out. A tensor no op lists and named `<op id>.<part>` (an attention's scores) goes with its op. It refuses, by name: a block that is not there or has no ops; ops of the block that are not next to each other in the file; a use among them; a weight read inside and outside; a tensor given out inside and outside; no input; a repeated block that reads and hands on different counts; no step about any of its ops. No part is written by hand. The lasting home for this is the generator: it sees the model's real module tree, and should write a module as a part itself; factoring a finished file is the way until it does.

**Checked on every real model** (`tests/modelDiagramComposeBlock.test.ts`: the gpt-2 and tiny-gpt fixtures, and the vault's gpt-2, qwen3.5-9b and maths-1m when the vault is there). Each block is cut out, both halves are written and read back, the caller is expanded with the part, and the result is compared with the generator's flat spec: ops in order with every field, every tensor's axes, role and note, every block's ops, repeat, name and pattern, axes, stream, streams, steps and source. Three differences are expected and named in the test: the `<use id>/` in front of inner ids; inner tensors and the use's block listed after the caller's own; and `parts`.

**The first model built from a part** is in the vault: `model-diagrams/llm/transformer-block/` (the part) and `model-diagrams/llm/maths-1m-from-parts/` (maths-1m with its block as one use of it, repeat 5). Both `.model.yaml` files were written by `factorModelBlockBlock` from `training/maths-1m/maths-1m.model.yaml`, and a test checks that they are what the function gives today and that they expand to the generator's model.

**Not done.** The layout does not yet draw a used model as a closed box (it reads the flat spec; `spec.parts` is there for it). Values files are not mapped onto expanded ids: a slice for `block/attn.out` has to be written under that id. A block with `repeat: 1` that is factored comes back without its block, since a use that runs once makes none. A caller's block cannot list a use among its ops. The generator's own `modeldiagram check` (Learn-AI) does not know `kind: use`, so it refuses a file with one. Literal sizes inside a used model (a weight written as `[width, 24]`) do not follow `with`; the shape rules catch the cases they cover.

## Op kinds are a registry (2026-12-10)

`modelDiagramOpKindsBlock.ts` holds one entry per op kind in `MODEL_OP_KINDS`: how an op of that kind is planned into bars and steps where it can stand (opening the stream, in a block's branch, closing a branch, or along the stream after the blocks), which branch a block holding it is, and whether it starts a tower. The planner in `modelDiagramLayoutBlock.ts` walks the ops and asks the registry; it no longer branches on kinds. A new op kind is one entry there.

What a step looks like and what its card says stay with its unit (sum, lookup, linear, softmax ...), because several op kinds share a unit. The drawing half still checks two kinds by name (a `position` op's sum, an `attention` op's heads), and the planner finds the first attention and MLP by kind for the model's facts.

Guard: `tests/modelDiagramOpKinds.test.ts` holds the whole view and every step of gpt-2, qwen3.5-9b, maths-1m, transformer-block and maths-1m-from-parts, with and without numbers, to hashes taken before the move (`tests/fixtures/model-diagram-engine/scenes.before.json`). `MODEL_SCENES_WRITE=1` takes them again, on purpose only.

## Surfaces

Added 2026-12-09. The scene has one more kind of thing, beside grids, slabs, rods, lines, sprites and dots: `scene.surfaces` (optional; a drawing with none leaves it out), each a `ModelDiagramSurfaceBlock`. A surface is a height over every point of a rectangle of ground, drawn as one smooth coloured sheet with a fine mesh on it.

**When to use one.** Only for a quantity that truly is a function of two ordered numbers (a loss as two scores move, a loss over two directions of the weights). A table whose rows or columns are things with names (pieces, areas, heads) stays tiles or lines: a sheet between two named things would draw numbers nobody measured. One real axis plus kinds (a loss against the training step, for eight areas) is a flat chart of lines, not ribbons in depth: that was tried in the training picture and taken out, because depth only made the lines hide each other. 3D is for two real axes. An attention pattern stays tiles for the same reason: its rows and columns are tokens, each cell is read and clicked on its own, and the mask is a hard edge a smooth sheet would blur.

**Its fields.** `key`; `c` (the middle of its ground), `w` and `d` (the ground's size, left to right and front to back); `nx`, `ny` and `heights` (`nx * ny` numbers in scene units, front row first, `heights[j * nx + i]`); `us` and `vs` (where each column and row stands, 0 to 1, when they are not evenly spaced); `colors` (one for each height, or colour stops blended by height: `{ stops, from?, to? }`, of which `{ low, high }` is the two-stop form; `MODEL_DIAGRAM_SURFACE_RAMP_BLOCK` is the engine's own, deep blue through teal, green and yellow to warm orange, all theme colours, so both themes work); `opacity`; `mesh` (lines along every few rows and columns and round the edge), with `every`, `line`, `lineOpacity`; `skirt` (a curtain from its edges down to the ground); `tilt` and `turn`; `pick` (`{ stop, sel? }`: a click flies there, and with `sel: { key }` it records the height nearest the click, `j * nx + i`, under that key of the state's `sel`, through the same road a slab's pick takes).

**Which way it faces.** The drawing lies in x and y and is looked at almost straight on, so a ground lying in that plane would show no height at all. A surface's ground is therefore leant back by `tilt` and turned by `turn` about its own up (`modelDiagramSurfaceAxesBlock`). With no tilt the ground is seen edge on and heights go up the page; a quarter turn of tilt lays it flat like a grid of tiles. The engine's own values (0.42 and 0.5 radians) show the ground from about 30 degrees above it with one corner forward, and heights still rise up the page. Everything that sits on a surface (a dot, an arrow, a word) is placed with `modelDiagramSurfacePointBlock(surface, a, b, h)`, the same function the renderer places the sheet's corners with, so they meet exactly.

**Drawing.** `modelDiagramSurfaceMeshBlock` (pure, tested) turns a surface into corners, triangles, mesh lines and a light for each corner; the renderer only colours them. A surface carries its own light: each corner's colour is its place along the stops (`modelDiagramSurfaceStopBlock`) times a light worked out from the slope there, with the sun at the front left and above, so a slope facing it is bright and one facing away is dark and the shape reads without the mesh. (The scene's own lights are nearly all ambient, and a sheet lit by them alone looked flat.) Each surface is one `BufferGeometry` drawn with a `MeshBasicMaterial` (one per opacity, kept and disposed with the others), both sides, a little see-through, before the other see-through things, and pushed back so its mesh lines show. The mesh lines are lifted 0.02 off the sheet, go into the scene's one line set, and are the background colour at 0.45 unless the surface names another. It is rebuilt with the scene and its geometry is freed in `wipe`. Labels keep off a surface as they keep off bars. `shrinkScene` in the training layout carries surfaces.

**A model inside a larger drawing.** `layoutModelDiagramBlock` also takes `quiet: true` (`ModelDiagramHostStateBlock`): a bar or step with no saved numbers is then not marked one by one, because the larger drawing says it once for the whole model. The training picture uses it when the run saved nothing from inside the model. A model page never sets it.

**Not done.** No test draws a surface on a screen: the geometry, the light and the colour places are checked by number, the look has to be judged by eye.

## Details in the app's side sheet: what is shown, and choices from outside

A page shows details of its own (an input in full) in the app's one side sheet, `SheetFrameBlock`, the frame every right-hand sheet in the app is built on. It does not get a panel of the drawing's own: a first version put a card in the drawing's inspector strip, and that was a second surface for something the app already had (Anurag, 2026-12-09).

- `onSelection(selection)` on the mount and on `ModelDiagramBlock`: told whenever what the drawing shows changes. `ModelDiagramSelectionBlock` is `{ focus, input, t, sel, tokens }`: the step in focus, the input's name, the row at work, what was picked under which key, and the input's pieces.
- `handle.select({ input?, t?, sel? })` on the mount, `choice` on `ModelDiagramBlock` (each new object is applied once): a choice made outside the drawing. Only what is given changes; a pick given as `null` is dropped.
- `detail: { label, keys? }` with `onDetail()` on the mount: a view button named `label`, and a pick in the drawing under one of `keys` (any pick when `keys` is absent; none when it is empty), ask for the details. A drawing filling the window steps back first, since the sheet is laid over the page. On `ModelDiagramBlock` it is `detail: { label, keys?, kind, title, content }`: the block opens the sheet, with the app's sheet header (`kind` over `title`, the close button) and `content` as its scrolling body.

Two bodies use it. `TrainingInputDetailBlock` (training page, key `train.pick`): the answer, each piece of the question as a chip that makes that piece the one guessed, the share and loss the model gives it at the training step shown with its most likely pieces, the positions the run saved in full, and every question of the saved batch. `ModelInputDetailBlock` (model pages): the prompt's pieces, each a button that makes it the row at work, and the other saved inputs. Each has a `...HeadBlock` function giving the sheet's `kind` and `title`. Both are plain units, tested in `tests/diagramInputDetailBlock.test.tsx`.
