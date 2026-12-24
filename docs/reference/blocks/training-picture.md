# The training picture

Part of the [key blocks reference](README.md). **Open when:** touching the picture of a real training run: its loop, the training-step row and Play, the numbers inside the model, the loss surfaces, or the input shown in the side sheet.

One training step of a real run, drawn as a loop in the model engine's scene, with a row that scrubs or plays through the run's snapshots. Paths are under `frontend/`; short names ending in `Block` are in `src/services/lego_blocks/units/`.

## The picture is a method file

`trainingDiagramLayoutBlock` (40 lines) places nothing. It hands the run's `<run>.method.yaml` to the method layout ([method-diagrams.md](method-diagrams.md)) with the run as the source of every number. Which parts a training step has, what each reads, their order and their rows are the file's to say, so **another way of training is another file**. A run without one draws nothing and says which file is missing. `tests/fixtures/method-diagrams/maths-1m.method.yaml` is a full example.

| File | Holds |
|---|---|
| `trainingRunFormatBlock` | parser and checker for a run's files; refuses by name. The shapes are in [DIAGRAM-FORMATS.md](../../contracts/DIAGRAM-FORMATS.md) |
| `trainingMethodSourceBlock` | **the one place that knows how a run's files are laid out**; what the part kinds are given; the shrinking of the model's scene |
| `trainingMethodForwardKindsBlock` | world, held-back questions, batch, target, guess, log ladder, loss over the run |
| `trainingMethodSurfaceKindsBlock` | the loss as two scores move; the measured landscape |
| `trainingMethodBackKindsBlock` | the model that opens in place, slopes, one slope, the average, the update, the weight table, its rows as arrows |
| `trainingMethodPenBlock` | how those kinds put shapes and words in the scene, so a label of one kind ranks the same everywhere |
| `trainingPictureMathBlock` | log levels, thinning a series for a log axis, how numbers are printed |
| `src/services/lego_blocks/units/modelDiagramTrainingRowBlock.ts` | what the mount shows with a `training` prop: the training-step row, Play, the position pager, loading snapshots, tables and inside values |
| `src/components/lego_blocks/integrations/TrainingRunPictureBlock.tsx` | the React block: fetches once per snapshot, shares the pick with the side sheet |

Reading a vault or a linked repository, and the page around the picture, live with the extension that owns the Textbooks tab.

## Decisions

- **The loop is the page, and the model is one part of it.** Drawing the model's own steps first and adding training after them was tried and rejected: it read as a model page with training on the end. The model is laid out as on its own page, then made small about its own middle (`shrinkModelSceneBlock`), so a step inside it looks as it does on a model page. A new kind of thing in a scene has to be added to that function, or it is left out of the model in the loop.
- **Closed, the model has no words.** It is a glass box; in focus it opens into its own steps.
- **Two levels of step.** A stop inside a part carries `sub: true` and its own `label` ("4.3 Key"). Previous and Next walk one level. In the address, a step inside the model is 100 plus its own number.
- **Every number is the run's.** A missing field is said in the step's words; nothing is filled in. A weight table with no place in the drawing is named beside it.
- **Nothing sits under the drawing.** The loss over the run and the held-back questions are parts of the scene, so they move with the training step.
- **The loss over the run is a flat chart on purpose.** It has one real axis, and the areas are kinds. See the surface rule in [model-diagram-layout.md](model-diagram-layout.md).
- **The share bars name the same few pieces at every training step**, the right one first, so the filling is seen growing.
- **The cloud starts every arrow from the average piece**, because the pieces share a large common part that would draw them all as one arrow. Its scale is this training step's. A note says it is a shadow and how much of the table's spread it holds.
- **The whole weight table is one grid in twelve shared colours.** It is little-endian float16 (`input_table/<step>.f16`), or the same bytes as base64 JSON where storage carries no binary. A run without it draws the frame and says so.
- **Playing is a timer that exists only while playing** ([ENERGY.md](../../contracts/ENERGY.md)), and it waits for a snapshot to arrive before moving to it.
- **Snapshots are about 1 MB each.** The first is kept, because sizes are compared with it, and a few more. Both the mount and `TrainingRunPictureBlock` hold a small cache; the second shares one fetch with the side sheet.

## What was picked

Picks live in the drawing's `sel`, by key:

| Key | Means |
|---|---|
| `train.pick` | a piece clicked in the batch: window x 100000 + position. It becomes the piece the picture follows |
| `train.block` | which of the repeated blocks' weight tables are shown; a click on a column of the size charts sets it |
| the surface part's own id | the height clicked on the loss sheet, `j * 49 + i` |

Only the run's chosen positions have every share saved. Any other has the right piece's share and the likeliest few, so its guess is marked `partial` and the card says so. The side sheet (`TrainingInputDetailBlock`) reads the pick through `onSelection` and changes it through `choice`; it keeps no copy.

A run names its weight tables as its training code does. A table entry with `op` and `block` is placed by those; matching by name (`trainingTableAddressBlock`) is the fallback for runs that do not write them.

## The numbers inside the model

`trainingInsideValuesBlock` is the one place that decides what the model inside is drawn from and which row is at work.

- A run may save an ordinary values file per question at some training steps (`values/<step>/q<question>.json`, listed in `values/index.json`). The mount asks for the saved step nearest the one shown, and the picture says once when they differ.
- A question of up to 32 pieces has every piece as a row. A longer one keeps 32, named by `row_ids`. When the followed piece is not among them, the last kept row is shown at work and the picture says so: the model layout has no way to show none.
- With nothing saved, the bars are drawn for shape and the open box says it once (`quiet`).
- **Slope and change columns are never drawn inside a focused step of the model.** They are sized for the whole box and stood over the step. The same numbers are written under that step instead.
- The layout does not check that a values file's tokens are the question's pieces. A test does, on the real files.

## The two surfaces

- **The loss as two scores move** (`surface`): the right piece's score by a and the strongest wrong piece's by b, from -3 to +3, every other score held still. Exact, from two saved shares (`trainingBowlLossBlock`). The height scale is the step's own and is written on the axis: one scale for the whole run left the sheet almost flat late in training. The arrow runs against the saved score slopes.
- **The measured landscape** (`landscape`): drawn only when the run has `landscape.json`, with the path training took. A step whose shadow falls outside the slice is said, not drawn. It draws `loss`, not `answer_loss`, and a click only flies to the step.

## Check a change

```
cd frontend
npx vitest run tests/training*.test.ts tests/methodDiagram.test.ts tests/diagramInputDetailBlock.test.tsx
node scripts/model-diagram-check.mjs --run <a run's picture folder> --quick
```

The tests use the real run too when it is on the machine, and `tests/fixtures/training-run/small-run` otherwise.
