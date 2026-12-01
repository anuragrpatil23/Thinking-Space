# Method diagrams: working notes

A method diagram draws one training step: what happens around a model's pass when the model is trained. It uses the model-diagram engine's renderer, mount and look ([MODEL-DIAGRAM-ENGINE.md](MODEL-DIAGRAM-ENGINE.md)), with its own format, parts and layout. Started 2026-12-01. Paths are under `frontend/` (`src/` for code).

## What exists

| File | Holds |
|---|---|
| `services/lego_blocks/units/methodDiagramFormatBlock.ts` | The format: types, the parser, and a checker that works every derivable number out again. |
| `services/lego_blocks/units/methodDiagramPartsBlock.ts` | One standard shape per kind of part, its card, its numbers table, and how numbers are written. |
| `services/lego_blocks/units/methodDiagramLayoutBlock.ts` | Where the parts stand and the lines between them. Gives the same scene type as the model layout. |
| `services/lego_blocks/integrations/modelDiagramMountBlock.ts` | Picks the layout by the spec (`isMethodSpecBlock`). A model takes the same path as before. |
| `services/lego_blocks/integrations/modelDiagramRendererBlock.ts` | Unchanged, except that a slab may carry a `pick` (a word that can be clicked). No model scene sets one. |
| `tests/methodDiagram.test.ts`, `tests/fixtures/method-diagrams/` | The checker, and all three methods drawn. The fixtures' numbers are made up, and are never a page. |
| `scripts/model-diagram-check.mjs` | Takes a `<method>.method.yaml` in place of a model's spec. |

Reading a vault, the shelf and the page live with the extension that owns the Textbooks tab.

## The parts

A part reads only parts listed before it, and does not know which method it is in. A new method is a new `.method.yaml` and its values. A new kind of part goes into the format first, then gets one shape.

| Kind | Shows | Reads |
|---|---|---|
| `text` | the words, who wrote them, which are marked, how each attempt ended | nothing |
| `model` | one box; opens its model page | the text, and an `update` when it reads with the changed weights |
| `chances` | the likeliest next words at each place | a model |
| `pick` | the chance of one word at each place: the word in the text, or the one named in `word` | chances (or a model, when its likeliest words are not shown), the text |
| `mark` | a number for each word, by `rule`: `surprise` (-ln p), `log_ratio` (ln p - ln q), `scale` (word number x attempt number), `given` | picks, or marks and attempt numbers |
| `verdict` | a number per attempt: the sum of its `terms`, each a number times named inputs | the text |
| `standing` | each verdict less the group's average, over its spread | a number per attempt |
| `combine` | a mean or sum, `over` words or attempts | a number per word or per attempt |
| `update` | a corner of one weight: before, slope, after | the final number |

- **Attempts are an axis, not a part.** They sit in the values file, each with its own words, its first marked word, and how it ended (`stopped`, `cut_off`). Every per-word part uses one word field, so a word has the same place in each. Attempts stack downward, and nothing is added after a last word.
- **Before and after.** A `mark` or `combine` with `beside: <earlier part>` draws that part's numbers in grey next to its own, on one scale. The earlier part has to be worked out the same way.
- **A step may show several parts** (`with: [ids]`). Each part is in exactly one step. The view frames the step's own part and any small neighbour it shows; the other parts keep their shapes, without labels.
- **Sums done by hand.** A chance above 0.5 is written with six digits in a card's sum, since three do not give its logarithm back.
- **Long texts.** At most 264 cells are drawn. Beyond that, each cell stands for several words, the same number in every attempt, and shows the largest of them, so a peak is never averaged away. The words themselves are only written when a cell is one word.
- **`cut_off`** is always available as a verdict input, so "a cut-off attempt scores 0" and "a charge per word after a marked place" are data.
- **Checked, not trusted.** Marks (except `given`), verdicts, standings, combines and `plain` update steps are recomputed, to the saved six digits. Plain steps are checked to 32-bit rounding. A pick has to match its place's chances where the word is among them. Only the drawn corner of weights can be checked; the rest is the run's word.
- **A values file names its run:** `run_id`, `sha256` of the raw output, `ran` (where, date) and `models` by role. A laptop run and a cluster run look the same.

## What the next two methods need

Both would use one thermodynamics problem with a numeric answer and a small thinking student. Nothing has been run or downloaded for them.

**RL with a checker** (the plain form in Shao 2024). Parts: `text` (by the student) to `verdict` to `standing`; `model` to `chances` to `pick` to `mark: surprise` to `mark: scale` (by standing) to `combine: words, mean` (each attempt divided by its own length) to `combine: attempts, mean` to `update`.
Data: every attempt's words and how it ended; the verdict's inputs (right or not, at least); at each written word, the student's chance and its five likeliest words; the chosen weight's corner before, its slope, and after. For the first step from the sampling model the chance ratio is 1, so its size clip does nothing and this sum has the same slope. Still to choose and say on the page: the number of attempts, the length cap, how a cut-off attempt scores, `spread: population` or `sample`, `plus`, and the optimiser. Shao's extra term that holds the model near its starting point has zero slope on a first step from that point, so it is left out of a one-step page.

**A teacher marking the student's own words.** Parts: `text` (by the student); a `model`, `chances` and `pick` for the student and again for the teacher; a second teacher `pick` with `word: </think>`; `mark: log_ratio` (student, teacher) to `combine: words, mean` to `update`.
Data: one student-written text; at each word, both models' chance for that word and their five likeliest, plus the teacher's chance of `</think>`; the weight's corner before, its slope, and after. Both models must split text into the same tokens, or the chances cannot be put side by side. **Check before running:** what the update's slope flows through. `combine` of log ratios is the number drawn. A method that trains on each word's log ratio as a fixed reward has a different slope from one that takes the slope of the whole sum over the vocabulary; the page must say which it is. If the mark is a sum over the vocabulary, the saved top words cannot rebuild it, so it is `rule: given`.

## How to check

```
npx vitest run tests/methodDiagram.test.ts
node scripts/model-diagram-check.mjs --spec <method>.method.yaml --values <run>.json --app --name <label>
```

- **Display asleep:** the check's Chrome draws with Metal, which stalls when the Mac's display sleeps (seen 2026-12-01: a hang, and one black shot). Pass `--chrome` a small script that adds `--use-angle=swiftshader --enable-unsafe-swiftshader` after its own arguments. Compare only shots taken with the same renderer.

## Not done

- On "The same text again", the word "language" beside "official" is dropped from the labels at 1,500 px (the check lists dropped words as `hiddenWords`). A click still shows it.
- A method page has no "Export as one HTML file".
- A chapter cannot place a method, and a question cannot point to a step of one.
- Several values files become buttons labelled "Run", but no method has more than one yet.
