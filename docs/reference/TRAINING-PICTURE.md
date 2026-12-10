# The training picture: working notes

One training step of a real run, drawn as a loop in the model-diagram engine's 3D scene, with a second control row that scrubs or plays through the run's snapshots. Opened from Textbooks, "How models are trained". Format of a run's files: the vault's `kai-workspace/universal/model-diagrams.md`, "Training runs". All paths below are under `frontend/`.

## The picture

The loop is the scene, numbered in its own order:

1. The world, and the sample read: a globe (asked for by Anurag on 2026-12-09, in place of the first glass columns). The sea is one ball; each area of maths is a land of small points around its own home on the ball, so the eight lands are the same size because the run did not record how many questions of each kind were read, and the page says so. Thin threads lift a few points off the globe into the small solid block that training read (questions read, pieces read, the dataset's name, how many questions were kept out). Built from the engine's existing dots and lines; nothing new in the renderer.
2. The text and the batch: each saved window is a strip of pieces, coloured by its area of maths.
3. What the text does: the counted shares, as fixed outlines.
4. The model: one glass box with its machinery inside. In focus it opens into its own steps, numbered 4.1, 4.2 and so on.
5. The model's guess: purple columns inside the outlines.
6. The gap, on the log ladder. The loss over the whole run sits in the corner above the ladder: one line per area of maths, an upright line at the current training step, and a purple point for the saved batch's loss. It is part of the scene, so it moves with the training step and with Play. Its axis starts at the first step the run wrote a loss for.
7. Slopes flow back (red, along the model's own lines, the other way). In focus the view is the slopes' own road: ladder, box, chart of sizes.
8. What one slope means (the three chosen weights, as triangles).
9. Average over the pieces.
10. The update.
11. The piece table: all 354 x 128 weights as red and blue bars.
12. The pieces, as arrows: the same table as a cloud of points. Then the next batch. A note beside the cloud, in every view, says it is a shadow and what share of the table's spread it holds (22% for maths-1m). In focus the ten digits, the right piece and the first six words of the menu are named.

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
