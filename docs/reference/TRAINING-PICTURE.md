# The training picture: working notes

One training step of a real run, drawn as a loop in the model-diagram engine's 3D scene, with a second control row that scrubs or plays through the run's snapshots. Opened from Textbooks, "How models are trained". Format of a run's files: the vault's `kai-workspace/sfresearch/how/learning/model-diagrams.md`, "Training runs". All paths below are under `frontend/`.

## The picture is a method file (2026-12-10)

The picture is no longer laid out by code written for one kind of run. A run's picture folder holds `<run>.method.yaml` (for maths-1m: `Learn-AI/math-world/data/runs/maths-1m/picture/maths-1m.method.yaml`, the same file as `tests/fixtures/method-diagrams/maths-1m.method.yaml`). It lists the parts of one training step, what each reads, the order of the walk-through, the forward row, the row back, the side pieces and the loop. `layoutTrainingDiagramBlock` hands it to the method layout with the run as the source of every number (`trainingMethodSourceBlock.ts`). Another way of training is another file. A run with no method file draws nothing and says so. The format's additions are in `METHOD-DIAGRAMS.md`.

What this changed in the drawing: places are worked out from sizes, so parts stand a little differently than when they were placed by hand; lines between parts are the layout's (straight, or across then down); the bowl's click is kept under its part's id (`train.surface`), not `train.bowl`. The sections below describe each part; where they give hand-set coordinates, those are now the part's own, measured from its middle.

To look at it: `node scripts/model-diagram-check.mjs --run <picture folder> --quick` shoots the whole picture and every loop step in both themes and lists label overlaps.

## The picture

The loop is the scene, numbered in its own order:

1. The world, and the sample read: a globe (asked for by Anurag on 2026-12-09, in place of the first glass columns). The sea is one ball; each area of maths is a land of small points around its own home on the ball, so the eight lands are the same size because the run did not record how many questions of each kind were read, and the page says so. Thin threads lift a few points off the globe into the small solid block that training read (questions read, pieces read, the dataset's name, how many questions were kept out). Built from the engine's existing dots and lines; nothing new in the renderer.
2. The text and the batch: each saved window is a strip of pieces, coloured by its area of maths.
3. What the text does: the counted shares, as fixed outlines.
4. The model: one glass box with its machinery inside. In focus it opens into its own steps, numbered 4.1, 4.2 and so on.
5. The model's guess: purple columns inside the outlines.
6. The gap, on the log ladder. The loss over the whole run sits in the corner above the ladder: one line per area of maths, each named at its right end in its own colour, an upright line at the current training step, and a purple point for the saved batch's loss. It is part of the scene, so it moves with the training step and with Play. Its axis starts at the first step the run wrote a loss for.
7. The loss as a surface: right of the ladder, the loss of the piece followed as a sheet over two scores, with the dot where the model is now and an arrow downhill; beside it, when the run measured one, the loss landscape with the path training took. See "Surfaces in the training picture" below.
8. Slopes flow back (red, along the model's own lines, the other way). In focus the view is the slopes' own road: ladder, box, chart of sizes.
9. What one slope means (the three chosen weights, as triangles).
10. Average over the pieces.
11. The update.
12. The piece table: all 354 x 128 weights as red and blue bars.
13. The pieces, as arrows: the same table as a cloud of points. Then the next batch. A note beside the cloud, in every view, says it is a shadow and what share of the table's spread it holds (22% for maths-1m). In focus the ten digits, the right piece and the first six words of the menu are named.

Nothing sits under the drawing (Anurag, 2026-12-09: a constant section under the picture is not part of the picture). The held-back questions are an island of tiles beside the globe, one tile a question, taller and darker the surer the model is of its weakest answer piece at this training step, with a count of how many are right; step 1's card lists them.

## What exists

| File | Holds |
|---|---|
| `src/services/lego_blocks/units/trainingRunFormatBlock.ts` | Parser and checker for `run.yaml`, `world.json`, `curve.json`, a snapshot. Refuses by name. |
| `src/services/lego_blocks/units/trainingPictureMathBlock.ts` | The maths as pure functions (shares, ladder, log levels, number formats). |
| `src/services/lego_blocks/units/trainingDiagramLayoutBlock.ts` | Pure: the run, one snapshot and the state go in; one scene comes out, in the model layout's own vocabulary. Every placement rule of the loop is here. |
| `src/services/lego_blocks/integrations/modelDiagramMountBlock.ts` | With a `training` prop: the training-step row (play, scrub), the position pager, snapshot and table loading. |
| `src/components/lego_blocks/integrations/TrainingRunPictureBlock.tsx` | The React block: the drawing, then the loss per area and the held-back questions under it. |
| `src/components/lego_blocks/units/AreaLossCurveBlock.tsx` | The flat loss curve per area. Not used now: the curve is drawn in the scene. Left in the tree with the other flat units. |
| `tests/trainingDiagramLayoutBlock.test.ts`, `tests/trainingRunFormatBlock.test.ts`, `tests/trainingPictureMathBlock.test.ts` | Unit tests; the real run in the vault is used when it is on the machine. |

The Textbooks wiring (route, loading from the vault) lives in the personal extension.

## Decisions

- **The loop is the page, the model is one part of it.** A first version drew the model's own steps as steps 1 to 17 and added training after them. That made a model page with training on the end, and was rejected (2026-12-09). The model's scene is now laid out as usual, then made small about its own middle (`shrinkScene`) and set inside a box. Everything is scaled together, frames included, so a step inside the model looks on screen exactly as it does on a model's own page.
- **Closed, the box has no words.** The model's labels are left out until the model, or a step inside it, is in focus.
- **Two levels of step.** A stop inside a part carries `sub: true` and its own `label` ("3.4 Key"). Previous and Next walk one level; the count reads "3 / 11" or "3.4". In the address a step inside the model is `stop=100 + its number`.
- **Every number is the run's.** A snapshot saves guesses and slopes, not what is inside the model, so the bars inside the box are flat and say so; the last bar (the shares) is real. Nothing is made up to fill a gap: a missing field is said in the step's words.
- **The same few pieces in both share bars**: the right piece first, then the pieces counted most often there. They do not change with the training step, so the filling is seen growing.
- **The cloud starts every arrow from the average piece.** The pieces share a large common part that would draw them as one arrow. The scale is this step's (the nineteen in twenty nearest), since one scale for the run would need its last snapshot.
- **The piece table is one grid of 45,312 tiles**, twelve shared colours (six strengths of red, six of blue), read from `input_table/<step>.f16` (little-endian float16). A run without that folder draws the frame and says the table was not saved.
- **Playing is a timer that exists only while playing** (the energy contract), and waits for a snapshot to arrive before moving to it.
- **Snapshots are about 1 MB each**: the first is kept (sizes are compared with it), and a few near the one in view.

## Not done

- The loss surface with the training path on it: waits for `landscape.json` (the real one, from a run that saved full weights). Room is left; nothing is faked.
- Per-table brightness on the red lines inside the box (the columns under the model show the sizes instead).
- One scale for the cloud across the whole run.
- The small flat units from the first round (`ShareStripBlock`, `LogLadderBlock`, `ConverterCurveBlock`, `ArrowShadowBlock`, `SlopeTrianglesBlock`, `AveragingArrowsBlock`, `TrainingStepControlBlock`) are still in the tree and no longer used by this picture.

## What the run did not record

Attention weights and every number inside the model; the learning rate and the optimiser's state; the true shares of question pieces; totals per counted level; the mix of question kinds.

## Surfaces in the training picture (2026-12-09)

Two things in the picture are drawn as surfaces (the primitive is in MODEL-DIAGRAM-ENGINE.md, "Surfaces"). Every height is a number of the run or an exact function of one. The first was tried inside step 6 and moved out the same day: with the bowl in its frame the ladder was small and the bowl was cut off, so the two sheets have their own step, 7, "The loss as a surface" (`train.surface`), framed to hold each whole sheet with its axes and captions. Step 6's frame is the ladder and the flat loss chart, as before.

- **The loss, as two scores move** (`train.bowl`, step 7). For the position followed, the loss when the right piece's score is moved by a and the strongest wrong piece's score by b, every other score held still: `trainingBowlLossBlock(pr, pw, a, b)`, exact from the two saved shares (`snapshot.chosen[].shares`). 49 by 49 heights over a and b from -3 to +3, a mesh line every fourth row and column, coloured by height with the engine's colour stops. The height scale is the step's own: the lowest loss on the square stands on the ground and the highest reaches the top, both are written on the height axis, and the caption says so. (A first version kept one unit of loss at one height for the whole run; late in training the sheet was then almost flat and could not be read.) The bright dot at the middle is where the model is now, with its loss beside it. The blue arrow runs downhill, against the saved score slopes (`score_slopes`: the right share minus 1, and the wrong share). For a piece picked in the batch only some shares were saved: the wrong piece is the largest saved one, and the picture says so. A click on the sheet is kept in `sel['train.bowl']` (the nearest height, `j * 49 + i`) and that place's two scores and loss are written there. The numbers along the two ground axes are at -2, 0 and +2, inside each edge, so two never stand at one corner.
- **The loss landscape** (`train.landscape`, step 7, beside the bowl), only when the source has `landscape` (from the run's `landscape.json`; maths-1m has none yet). The measured loss over a slice of all the weights, `loss[i][j]` at `a[i]`, `b[j]`, with the same colour stops and mesh, on its own height scale, and the path training took: each saved step at its shadow on the slice, at `loss_on_slice`. This training step's point is drawn only when the path has that step; otherwise the picture says it has no saved place. Steps whose shadow falls outside the slice are counted and said, not drawn. The final weights (a = 0, b = 0) are marked on the ground. With no landscape nothing is drawn and nothing is said.

**The loss over the whole run is a flat chart, on purpose.** For a few hours on 2026-12-09 it was a ridgeline of ribbons in depth, one per area. Anurag judged the 3D unnecessary and it was taken out: loss against step has one real axis, and the eight areas are kinds, so depth adds nothing but lines hiding each other. The rule: a surface only where there are two real axes. The chart is one line per area on a shared loss axis, above the ladder in step 6. Two things were kept from the ribbon version: the lines are thinned into 60 stretches of the log step axis (was 36), and every area is named at the right end of its line, in the line's colour (label class `area c1` to `area c8`), the names moved apart to at least one line of text with a thin line leading back to the curve.

Not done: the landscape draws `loss` only, not `answer_loss`. A click on the landscape flies to the step and records nothing.

## The input in full, in the side sheet

A click on a piece of the saved batch (step 2) follows that piece and opens the app's side sheet; the Input button opens it too. Its head is the question; under it the answer, every piece of the question (the marked one is the piece the model must guess; a click on another follows it), the model's share and loss for that piece at the training step shown, with its most likely pieces, and two lists to follow something else: the positions the run saved in full, and all the questions of the saved batch (each followed from where its answer starts). For a piece picked in the batch the run saved the right piece and the 16 most likely, and the sheet says the rest were not saved. The sheet and the drawing share one state: the pick lives in the drawing (`sel['train.pick']`, window times 100000 plus position), the sheet reads it through `onSelection` and changes it through `choice`.

A run with a `landscape.json` has it passed to the layout as `landscape`; when the file is refused the run page says why and the rest is drawn.

## The model inside draws like a model page (2026-12-09)

Anurag opened steps 4.1 and 4.3 of maths-1m and saw every bar marked "(not saved: drawn flat)", two rows, and large red and blue blocks over the step. Three changes.

- **Real numbers when the run has them.** The source takes `values?: { values, step, question }`: an ordinary values file (the format a model page reads) for one question of the drawn batch, whose tokens are that question's pieces, taken at training step `step`, for the question at place `question` in the run's list of drawn questions. Learn-AI writes them in the run's picture folder as `values/<step>/q<place>.json`, with `values/index.json` (`steps`, `questions`, `block`, `note`); maths-1m has one step, 468,315 (the final weights, not a snapshot step), for all 72 drawn questions, with block 0's numbers inside the blocks. Nothing in the layout reads a path. `trainingInsideValuesBlock(src, focus)` is the one place that decides what the inner model is drawn from and which row is at work. With values for the question followed it hands on those values as they are. A question of up to 32 pieces has every piece as a row, and the row at work is the followed position minus the question's start. A longer one keeps 32 rows, named by `row_ids` on each slice, and the row at work is where that place stands among them. When the followed piece is not among the kept rows, the last kept row is shown at work (the layout always shows one) and the picture says "this piece's row was not saved; the rows kept are the last N pieces, and the last of them is shown at work". The inner model is laid out by `layoutModelDiagramBlock` exactly as on a model page (tested on a made-up file and on the run's real files: the inner scene equals that layout, shrunk). A bar the file does not hold is marked as a model page marks it.
- **Another step's numbers are said once.** When the values' step is not the training step shown, the open box carries one line, "the numbers inside are from training step N, the nearest one saved", and each inner step's card has the same sentence as a note.
- **No numbers: one quiet line.** When the run saved nothing from inside the model (or only for another question), the bars are still drawn for shape with the pieces read as rows, but no bar and no step is marked one by one: the open box says once "the run saved no numbers from inside the model: the bars inside show its shape, and the rows are the pieces read", and the inner cards carry it as a note. The model layout takes `quiet: true` for this (`ModelDiagramHostStateBlock`, apart from the pass state a model page fills in).
- **Slope and change columns stay out of a focused inner step.** The red and blue columns are sized for the whole box (up to 7 units tall before shrinking), so inside one step they stood over the step and its title. They are now drawn only in the whole picture, with the box open, and in the loop's own steps. With one step of the model in focus there is no column; the same numbers are written under the step for that step's weight tables at the block shown ("blocks.2.up.weight: slope size 0.0123, moved 0.000045"), at most four lines and a count of the rest.

Not done: when the followed piece's row was not kept, a row is still shown at work (the last kept one), with the sentence above; the model layout has no way to show none. The layout does not check that the values file's tokens are the question's pieces (the test does, on the real files). The file's `reply` and `answered_right` are not shown by the layout.
