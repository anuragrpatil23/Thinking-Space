# Training picture: working notes

The picture of a whole training run, drawn from the run's own files in `model-diagrams/training/<run>/`. Built 2026-12-09 (brief: `lifeblood_systems/sfresearch/projects/learn-ai/training-picture-brief-2026-12-09.md` in the vault, from w-learn-ai-936cac). The design it follows: `lifeblood_systems/sfresearch/projects/learn-ai/training-picture-design.md`. The format: the vault's `kai-workspace/universal/model-diagrams.md`, "Training runs". Paths below are under `frontend/src/` unless they say otherwise.

## What exists

| File | Holds |
|---|---|
| `services/lego_blocks/units/trainingRunFormatBlock.ts` | Types, parsers and checks for `run.yaml`, `world.json`, `curve.json`, `snapshots/<step>.json`; a file that does not match its run is refused by name. `trainingFocusBlock`: one chosen position at one snapshot (its question, right piece, outline to fill, guess, score slopes). |
| `services/lego_blocks/units/trainingPictureMathBlock.ts` | The maths as geometry: share strip, ladder rungs, scores from shares, converter curve, bowl and proportional score, score slopes, table sizes by part, averaging walk, 3D shadow turn and dot product, log step axis. |
| `services/lego_blocks/units/trainingPictureStyleBlock.ts` | Area colours, piece-kind colours, piece labels. |
| `components/lego_blocks/units/TrainingStepControlBlock.tsx` | The one control: scrub and play over the snapshot steps. Plays only once the shown snapshot has loaded; a timer only while playing. |
| `components/lego_blocks/units/ShareStripBlock.tsx` | A share as one strip cut into pieces, coloured by kind; counted shares as outlines, the guess filling them. |
| `components/lego_blocks/units/LogLadderBlock.tsx` | The log ladder: rungs at 100%, 36.8%, 13.5% ...; the guess's loss and the counted floor as rungs down. |
| `components/lego_blocks/units/ConverterCurveBlock.tsx` | e^score: scores in, heights out. |
| `components/lego_blocks/units/ArrowShadowBlock.tsx` | Arrows by their shadow in 3D, drag to turn, the output arrow and its shadow on another; always says the share of spread held. |
| `components/lego_blocks/units/AreaLossCurveBlock.tsx` | Loss or accuracy per area on a log step axis, floor and "knowing nothing" lines, step cursor, click to pick a step. |
| `components/lego_blocks/units/SlopeTrianglesBlock.tsx`, `AveragingArrowsBlock.tsx` | Rise-over-run triangles (a chain of them is the chain rule); many small arrows head to tail adding into one. |
| `components/lego_blocks/hooks/useTrainingSnapshotBlock.ts` | Loads the shown snapshot only, keeps the last one on screen while the next loads, keeps 4 plus the first (the pulse compares against step 0), fetches the next ahead. |
| `components/lego_blocks/integrations/TrainingPictureBlock.tsx` | The top view, left to right (world, text, counted, model, guessed), the loop and gap underneath, the curve, held-back questions and piece arrows below. |
| `components/lego_blocks/integrations/TrainingZoomBlock.tsx` | The seven zooms of the design's "Zooming in" table. |
| `components/lego_blocks/integrations/TrainingPicturePartsBlock.tsx` | Shared by both: the derived view, the question piece by piece, the held-back grid, the piece arrows. |
| `tests/trainingRunFormatBlock.test.ts`, `tests/trainingPictureMathBlock.test.ts` | Unit tests on a tiny hand-made run; plus every run in the vault (found through `THINKSPC_VAULT_ROOT`) read and checked: snapshot files match the steps, shares add to 1, score slopes are share − 1 and share, the averaged slope is the mean of the per-piece slopes. |

Personal repo (`personal_extension/thinkingspace-personal/`): `services/orchestrators/trainingRunsOrch.ts` (finds runs, reads them, one snapshot at a time), `components/lego_blocks/hooks/useTrainingRunBlock.ts`, `components/lego_blocks/integrations/TrainingRunPageBlock.tsx` (page and shelf cards), wired in `TextbooksOrch.tsx` and `TextbookShelfBlock.tsx`.

Address: `/textbooks?training=<run folder>&step=<training step>&focus=<chosen position index>&zoom=<part>`. The step is a real training step; the nearest snapshot is shown.

## Decisions

- **Plain SVG, not three.js.** Everything but the block drawing is 2D bars, ladders and curves; the 3D shadow is a few hundred points turned in SVG. Nothing heavy loads with the page, and it redraws only when the step, the followed position or the turn changes. The block drawing is the model-diagram engine itself, loaded lazily inside the Model zoom.
- **The top view's model is a schematic, the zoom is the engine.** The engine draws one model at full size with its own strip and cards; inside the top view a compact row of blocks on the highway carries the backward pulse instead. Opening "Model" shows the engine's drawing of `<run>.model.yaml`.
- **One position is followed.** The shares, ladder, converter and slopes follow one of the run's chosen positions (picker under the step control), since only those carry every share and score slope. The text column draws every position of that position's question.
- **The outline a guess should fill** is the true share for an answer piece (all on the right piece) and the deepest counted level (last 3 pieces) for a question piece, labelled as such, since question pieces' true shares are not known (sg-c4d3ce).
- **The backward pulse is measured against step 0.** Each part glows by its slope size on a log scale from step 0's size down to a thousandth of it. The first snapshot is always kept loaded for this.
- **The loss curve** is the answer loss per area: from the snapshot test scores before step 100, then the training loss every 100 steps, thinned to about 240 points along the log axis. The floor line is 0 (every answer piece is decided by the maths); "knowing nothing" is ln of the menu size.
- **Scores are recovered from shares** (ln share, plus one shift; the top is put at 2), since only gaps matter; the run does not record raw scores and does not need to.

## Left out, because the run does not record what it needs

- An answer digit looking back at its question digits (attention weights at the chosen positions).
- Each level's total over the training text equal to the number of pieces (the level totals).
- How often each kind of question was written down.
- Step size × slope worked out (the learning rate and optimiser state); the change is shown as measured beside the slope.
- The floor for question pieces (their true shares, sg-c4d3ce).
