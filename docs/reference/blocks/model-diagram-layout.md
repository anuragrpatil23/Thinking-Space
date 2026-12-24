# Model diagrams: layout rules, labels and surfaces

Part of the [key blocks reference](README.md). **Open when:** changing where something stands in a model drawing, adding an op kind, touching labels, or drawing a surface.

The engine around this is in [model-diagram-engine.md](model-diagram-engine.md). Paths are under `frontend/`; short names ending in `Block` are in `src/services/lego_blocks/units/`.

| File | Holds |
|---|---|
| `modelDiagramLayoutBlock` | the way in: `layoutModelDiagramBlock` calls the files below in their order |
| `modelDiagramSceneBlock` | the scene's types, and the state it is laid out for |
| `modelDiagramPlanBlock` | the planner: every step and bar and where it stands, before any number is read |
| `modelDiagramReadingsBlock` | what the saved numbers of one input say: words, row names, each bar's rows, the head, example and pass |
| `modelDiagramWorkingsBlock` | the arithmetic behind the number each step shows |
| `modelDiagramPenBlock` | putting lines and labels into the scene, and the drawing handed from file to file |
| `modelDiagramBarsBlock` | the bars, and a layer's table of weights |
| `modelDiagramRoomBlock` | the room a step takes, and where the camera looks |
| `modelDiagramUnitsBlock` | the working part of each step |
| `modelDiagramRoutesBlock` | ghosts, lines from row to row, region names, the way back to the start |
| `modelDiagramCardsBlock` | the cards under the drawing, and the table of a clicked bar |
| `modelDiagramOverlayBlock`, `modelDiagramPartsBlock` | addresses and numbers put on a drawn model; a model inside a model as a box |
| `modelDiagramNumbersBlock` | how a number is written, and how many columns a row is drawn with |
| `modelDiagramOpKindsBlock` | one entry per op kind: how it is planned into bars and steps |
| `modelDiagramMixStepsBlock` | the sums of the steps that mix rows by a share, and the path of rows kept for later |
| `modelDiagramSurfaceBlock` | surfaces: the type, the geometry, the light |
| `modelDiagramTextsBlock` | the standard words for each kind of part |
| `modelDiagramLabelsBlock` | which labels stay, move, shrink or give way, in screen space |

The layout is pure: the same spec, values and state always give the same scene. It plans once per spec (cached), then lays the scene out again on every state change.

## Adding an op kind

- **`modelDiagramOpKindsBlock` holds everything the planner knows about a kind**: how it opens the stream, stands in a block's branch, closes a branch, or stands on the stream after the blocks; which branch a block holding it is; whether it starts a tower. The planner walks the ops and asks `MODEL_OP_REGISTRY_BLOCK`. Do not put a kind's name in the planner.
- A new kind is an entry there, plus its name in `MODEL_OP_KINDS` (`modelDiagramFormatBlock`) and in the schema, which changes first ([DIAGRAM-FORMATS.md](../../contracts/DIAGRAM-FORMATS.md)).
- What a step looks like and what its card says belong to its unit (sum, lookup, linear, softmax), because several kinds share one. Two kinds are still checked by name after the plan (a `position` op's sum, an `attention` op's heads), and the planner finds the first attention and first MLP for the model's facts.
- **The guard is `tests/modelDiagramOpKinds.test.ts`**: it hashes the whole view and every step of five real models. `MODEL_SCENES_WRITE=1` takes the hashes again. Never do that to make a change pass; do it only when the drawing was meant to change. Models that live in the vault are skipped where the vault is absent.

## Where things stand

- **One op, several stops.** Attention opens into query, key, value, similarity, attention weights, mix, output layer, and a gate when the file has one. An MLP opens into two, a gated one into four, a memory into six. `step` is the file's step; `part` is the stop inside it.
- **Columns are drawn on a log scale.** Every doubling of a row's true size adds four columns: 768 draws 8, 3,072 draws 16, at most 32. A size of 32 or less is drawn as it is. The true size is written under the bar. Rulers are to one scale up to 3,072 and broken above it, and the legend says so.
- **A tower is a lane.** An op of a kind with a `tower` (`patchify`, `embed`) that reads only inputs starts a lane to the right of the last one. A `join` gets an orange line from the other tower.
- **Rows.** A long branch, or one with another branch of the same block to come, hands the stream to a new row. Each new kind of block starts one too, and so does a hand-over: four or more steps after a tower's blocks. The drop to a row whose branch is attention or a memory is 44, any other 30, because those stand taller over the stream. A block is drawn once and its repeats are ghosts with a count.
- **The step in focus takes the room it needs.** Inside that room (`openModelDiagramStepBlock`) a neighbour keeps its bar and gives up its circle, fan of lines and title. A bar that still sits inside the view steps back, up or down, until it is clear (`layoutShifted` lays the scene out a second time for this).
- **Spacing depends on the stage.** The mount passes the stage's size (`state.stage`, to the nearest 5 px) and lays the focused step out again when it changes, so numbers do not run together in a small window.
- More than 24 stops makes a model `dense`: titles are set on one line.

## Steps that mix rows by a share

Made for nanochat (2026-12-23), for any model that has them. Their arithmetic is `modelDiagramMixStepsBlock`; `tests/modelDiagramMixSteps.test.ts` holds every sum shown to the number the model made.

| Step | In the file | Saved numbers it reads |
|---|---|---|
| Smear: a row takes a share of the row before | kind `smear`, one input | `<op>.gate` (a sum per row, the first written -1e9), `<op>.gate.weight`, `<op>.scale` |
| Blend: the stream and an earlier row, each times a number | kind `blend`, two inputs, the stream first | `<op>.scale`: one number per input |
| Backout: a share of kept rows is taken away | kind `blend` with `minus: true` | `<op>.scale`: one number, the second input's |
| Value table: a second token table added to attention's values | an `embed` op in the block; its output is the attention op's second input, with `gate_max` | `<attn>.table_gate` (a sum per head), `<attn>.table_gate.weight`, `<attn>.v_sum`; other heads: `attention_heads.<attn>.<head>.v_sum` |
| Softcap | kind `act` with `cap`, called `softcap` when it stands on the scores | `<op>.top`, also in `top_by_pass` |

- **A gate is saved before its sigmoid**, so its layer's sum adds up; the step that uses it works the share out and says so.
- A kind with `onRow` (blend, smear) stands on the stream's own row when it comes before a block's branch.
- **Rows kept for later are carried by an orange line** (`plan.kept`): from the step that made them to a blend further on, or out of the repeated blocks when no drawn step made them.
- Blocks that differ (every second one has a value table) are two blocks in the file, each drawn once.

## Where the numbers come from

Inner tensors are looked up in `values.slices` by fixed names: `<op>.q`, `.k`, `.v`, `.scores`, `.weights`, `.mixed`, `.gate`, `.state`; `<mlp>.pre`, `.up`, `.act`; weights as `<op>.<part>.weight` and `.bias`; a position table's picked rows as `<op>.rows`; the likeliest words as `<op>.top`. Weights shared by all inputs come from the model's `weights.json` and are merged in before the engine sees them.

- **A head's numbers are never the first head's standing in.** Other heads use `attention`, `attention_scores` and `attention_heads` when the file has them. Without them the bar is drawn empty, and the head picker says the numbers were not saved. When only a head's last row was kept, `attention_last_row` draws that row alone.
- `picture.first_row` and `last_row` tint the rows that are the picture's tokens. The parser passes this, `attention_last_row`, `attention_last_row_every` and an op's `act` through.
- A slice whose rows are one block per example gets an example slider.

## Labels

Placement is a pure function, so "labels do not overlap" is a test. Each label has a mode:

| Mode | Behaviour |
|---|---|
| `fixed` | stays where the layout put it (a number beside its line). With `thin`, a run of them drops names in between, like axis ticks; `keep` marks the row in use, which always shows |
| `nudge` | always shows, moved by the smallest step that clears the others |
| `slide` | a title: moves whole lines, then half its width sideways, then shrinks to its number. Never hidden |
| `dock` | the written-out sum, in the stage's top left corner |
| none | gives way, lowest rank first |

A label that can move also keeps off the bars and circles (`walls`) and off the buttons laid over the stage. A caption is anchored by its bottom edge and grows upward, so it cannot hang into the bar it names.

## Addresses and overlays

A larger drawing puts its own numbers on a model's parts by the model file's ids. `modelDiagramAnchorsBlock(scene)` lists where each op and tensor stands; it reads the scene's own places, so it works on a scene that was moved or shrunk. `paintModelDiagramOverlayBlock` draws one column per number and **returns the addresses it could not find**: say them, do not drop them. The training picture uses both for slope and change sizes.

## Lighting parts

`focus` opens up one step. A drawing (`kit.model`) can also light several steps, the token numbers, or half of a step. `modelDiagramLightBlock` holds all of it:

- **Ids become pieces** (`modelDiagramPiecesBlock`): a step, all of an op's steps, one table of the embedding, a layer without its bend, the bend, the token numbers. The names are the model file's. Only the bend has none, so it is `<op>.bend`.
- **The layout takes `light: { steps, reads, makes }`** in its state and colours by it in place of `focus`: whose input tiles, whose own row and tile. No light, no difference: `scenes.before.json` still holds. With several lit nothing opens up, so nothing moves; a half keeps its step in focus, so it does.
- **`lightModelDiagramSceneBlock` finishes the scene**: it takes the colour off the other half, draws the token numbers and returns the lines to draw thick. The numbers' blocks are drawn only then, since the app writes the words there.
- **The chosen head holds while a lit step has heads**, as with `focus`.
- An old single-step call goes the old way through `kit.model.highlight`, before any of this is asked.

Tests: `modelDiagramLight.test.ts`, `drawingModel.test.ts`.

## Surfaces

`scene.surfaces` (optional) holds smooth sheets: a height over every point of a rectangle of ground.

- **Use one only where there are two real, ordered axes** (a loss as two scores move; a loss over two directions of the weights). A table whose rows are named things stays tiles: a sheet between two named things would draw numbers nobody measured. One real axis plus kinds is a flat line chart. Ribbons in depth were tried for that and taken out, because the lines only hid each other.
- **The ground leans.** The drawing lies in x and y and is looked at almost straight on, so a flat ground would show no height. `tilt` and `turn` default to 0.42 and 0.5 radians, seen from about 30 degrees above. Place anything that sits on a sheet with `modelDiagramSurfacePointBlock`, the function the renderer uses for the corners, so they meet exactly.
- **A sheet carries its own light**, worked out from its slopes, because the scene's lights are mostly ambient and a sheet lit by them alone looked flat. `modelDiagramSurfaceMeshBlock` works out corners, triangles, light and mesh lines, and is tested; the renderer only colours them.
- Colours for "how much" use `MODEL_DIAGRAM_SURFACE_RAMP_BLOCK`, which is made of theme colours, so both themes work.
- A click records the nearest height, `j * nx + i`, under the key its `pick.sel` names.
- `tests/modelDiagramSurfaceBlock.test.ts` checks geometry, light and colour by number. Nothing tests how it looks.

## Known limits

- There is one planner for one stream. A model used inside another is laid out flat and boxed afterwards; it cannot be placed freely.
- The batch is drawn as slabs behind each bar, and one example's numbers are read at a time.
