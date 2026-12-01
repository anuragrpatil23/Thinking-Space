# Method diagrams: working notes

A method diagram draws one training step: what happens around a model's pass when the model is trained. It uses the model-diagram engine's renderer, mount and look ([MODEL-DIAGRAM-ENGINE.md](MODEL-DIAGRAM-ENGINE.md)), with its own format, parts and layout. Started 2026-12-01. Paths are under `frontend/` (`src/` for code).

## What exists

| File | Holds |
|---|---|
| `services/lego_blocks/units/methodDiagramFormatBlock.ts` | The format: types, the parser, and a checker that works every derivable number out again. |
| `services/lego_blocks/units/methodDiagramPartsBlock.ts` | One standard shape per kind of part, its card, its numbers table, and how numbers are written. |
| `services/lego_blocks/units/methodDiagramEquationBlock.ts` | The sum a part does, written out with its real numbers. |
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
| `question` | the words of the first attempt that come before its first marked word | nothing |
| `text` | the words, who wrote them, which are marked, how each attempt ended | nothing, or the closed model that wrote it |
| `model` | one box; opens its model page. `setting` says how it was run ("thinking on") | the text, and an `update` when it reads with the changed weights. With `closed: true`, the question |
| `chances` | the likeliest next words at each place | a model |
| `pick` | the chance of one word at each place: the word in the text, or the one named in `word` | chances (or a model, when its likeliest words are not shown), the text |
| `mark` | a number for each word, by `rule`: `surprise` (-ln p), `log` (ln p), `log_ratio` (ln p - ln q), `product` (word number x word number), `scale` (word number x attempt number), `minus` (attempt number - word number), `ratio` (p / q), `limited` (see below), `given` | picks, or marks and attempt numbers |
| `verdict` | a number per attempt: the sum of its `terms`, each a number times named inputs | the text |
| `standing` | each verdict less the group's average, over its spread | a number per attempt |
| `share` | an attempt's number divided by its words: what falls on each word | a number per attempt |
| `combine` | a mean or sum, `over` each attempt's `words`, the `attempts`, or `all_words` of every attempt together (one number) | a number per word or per attempt |
| `update` | a corner of one weight: before, slope, after. A plain step goes `down` for a loss (the default) or `up` for a score (`direction`) | the final number |

- **The method's regular name** goes in `known_as`, beside the plain `name`. The page shows it under the title, and the shelf shows it on the card. Check it against the page's sources first.
- **The sum, written out** (`methodEquationBlock`) is in the top left corner of each step that works something out, as on a model page. It gives the symbols, what they mean, the real numbers put in, and the result, for the word, attempt or weight in use. The digits are chosen so the written sum works out by hand, up to a limit. A long sum shows its first 8 terms, the rest as one number, and the total. The view leaves clear room for it. A `given` mark has none, because the app does not work it out.
- **A closed model** (`closed: true`) wrote the text. It reads the question, the text reads it, and nothing inside it is drawn. Its `note` is required and says where the text came from, and whether the model was run for the page.
- **The loop** (`loop: {from, to, label, note}`) is a dashed line from the model that reads with the changed weights back to the first part. `label` and `note` are its only words. It never carries a measured number, so the note says if later steps were not run.
- **A check** (`check: true` on a step) puts a dashed outline round its parts, in each row, saying it is not part of the loop. A loop cannot start inside one.
- **Joining lines** to a part more than one row down run in a channel to the right of every part, never through the rows between.
- **Attempts are an axis, not a part.** They sit in the values file, each with its own words, its first marked word, and how it ended (`stopped`, `cut_off`). Every per-word part uses one word field, so a word has the same place in each. Attempts stack downward, and nothing is added after a last word.
- **Two numbers in one cell.** A `pick`, `mark` or `combine` with `beside: <earlier part>` draws that part's numbers in grey next to its own, on one scale. The earlier part has to be worked out the same way (a pick: the same named word and scale). They are called before and after and joined by an arrow, unless `names: [a, b]` gives other names (the student and the teacher), and then "vs" joins them. With several words in a cell, the two bars may come from different words.
- **Tiny chances.** A `pick` with `scale: log` draws powers of ten. A full bar is 1, and no bar is the lowest saved chance on any log-scale pick of the same named word, rounded down to a power of ten. The drawing says both ends.
- **A model's name** stands below its box, with room kept on each side. A joining line can still cross its second line, and a step's title can cover the top of a part below it (step 12 of "A teacher marks the student's own words").
- **A click** on a cell of several words picks its first word that gets a mark, not the tallest. A step's card and the numbers panel count words from the start of the question.
- **Sums that add up.** A plain step's card writes as many digits of the weight and its slope as the sum needs to end at the saved result.
- **Bars, one per attempt.** With more than two bars, the numbers show only when the part is in view, so the whole view stays readable. An attempt's name stands once under its bar or pair of bars. Under a `share`, or a mean over words that is not `beside` another, so does the length it was divided by.
- **A step may show several parts** (`with: [ids]`). Each part is in exactly one step. The view frames the step's own part and any small neighbour it shows; the other parts keep their shapes, without labels.
- **Sums done by hand.** A chance above 0.5 is written with six digits in a card's sum, since three do not give its logarithm back.
- **A ratio** (`rule: ratio`, two picks) has bars that start at 1. All the ratios in a method share one scale, so rounding never fills a cell. A cell of several words shows the one furthest from 1. Ratios are written with three decimals.
- **A limited mark** (`rule: limited`, `limit: e`) reads a ratio mark and a word number A: the smaller of r x A and c x A, where c is r kept between 1 - e and 1 + e. Its card counts the words whose ratio is past the limit, and those held by it. A word is held when the limited product is strictly smaller. A word can be past the limit and not held.
- **Steps in a row.** When an update depends on an earlier one, through any of the parts it reads, its `before` has to equal the `after` of the latest such update, on the same weight and the same corner. Updates that do not depend on each other, such as those of two models, are not compared.
- **What a card says about a given mark or a ratio** is its range and how many words are on each side of where its bars start, not how its size is shared out. A `minus` mark gets both.
- **Small numbers.** Below 0.1 a number gets two significant digits (0.029, 0.027), so two close results do not look the same.
- **Tall drawings** get wider rows once the rows add up to more than 440. The camera's far end moves out only for a view too far off for its usual 1,200. Before that, the whole view of a tall method, or of a wide one on a narrow stage, could be blank, and the check script reported no errors or overlaps. So look at the whole view's picture.
- **Long texts.** At most 264 cells are drawn. Beyond that, each cell stands for several words, the same number in every attempt, and shows the largest of them, so a peak is never averaged away. The words themselves are only written when a cell is one word.
- **`cut_off`** is always available as a verdict input, so "a cut-off attempt scores 0" and "a charge per word after a marked place" are data.
- **Checked, not trusted.** Marks (except `given`), verdicts, standings, combines and `plain` update steps are recomputed, to the saved six digits. Plain steps are checked to 32-bit rounding. A pick has to match its place's chances where the word is among them. Only the drawn corner of weights can be checked; the rest is the run's word.
- **A values file names its run:** `run_id`, `sha256` of the raw output, `ran` (where, date) and `models` by role. A laptop run and a cluster run look the same.

## RL with a checker, as drawn

The plain form in Shao 2024, drawn as a score to raise. Parts: `text` (by the student) to `verdict` to `standing`, with `share` beside it; `model` to `chances` to `pick` to `mark: log`, whose per-attempt mean is kept for later; then `mark: scale` by standing, `combine: words, mean`, `combine: attempts, mean`, and an `update` with `direction: up`. Then a second reading, beside the first. `tests/fixtures/method-diagrams/checker-score.method.yaml` is the same wiring without `chances`, on made-up numbers.

- **Why this sum is enough for a first step.** When the student is still the model that wrote the attempts and is also the fixed reference model, each chance ratio is 1, its limit does nothing, and the reference term has no slope. Equation 20 in the paper is then standing / length times the slope of ln(chance), averaged over attempts. Later steps on the same attempts need the ratio and its limit; see PPO below.
- **The standing.** The paper gives (score - average) / standard deviation, without saying n or n - 1. The page uses n - 1, as TRL does, and leaves out TRL's 0.0001 because the paper has none (TRL's main branch, read 2026-12-01).
- **`share` is for seeing, not for the sum.** The same division happens inside the mean over words, so nothing reads `share`.
- **Sampling.** Attempts are drawn at temperature 1, with no filter or penalty, so the chance a word was drawn with is the model's own. With a filter or a penalty it is not, and the page would have to say which one is trained on.

## A teacher marks the student's own words, as drawn

The standard form in Ko 2026 (arXiv 2603.11137, equation 1), for one attempt and a first step, as a score to raise. Parts: `text` (by the student); a `model`, `chances` and `pick` for the student and then for the teacher; `mark: log_ratio` (the teacher's pick, then the student's); `mark: log` of the student's pick; `mark: product` of those two; `combine: words, mean`; an `update` with `direction: up`; then a second reading by the student. Two more log-scale picks of `</think>`, the student's and the teacher's side by side, show closing the thinking at every place, whatever was written. `tests/fixtures/method-diagrams/teacher-fixed.method.yaml` is the same wiring, on made-up numbers.

- **What the slope flows through.** The mark is a fixed number, so only ln(the student's chance) has a slope, and no word's mark is added to earlier words. The slope of the whole difference between the two models' chances over the vocabulary is another form, and is not drawn. Its saved top words could not rebuild it, so it would be `rule: given`.
- **The clip.** Li 2026i (arXiv 2609.37326, equation 1) clips each mark to between -1 and 1. No rule does this yet, so a clipped page would need one.
- **How much a few marks carry.** Ko's "update energy" (equation 3) is mark squared times one minus the sum of the student's squared chances, over the most negative marks. The share of the sum of |mark| is a different measure. A page names the one it gives and does not compare the two.
- **Both models need the same words.** The run checks that the prompts and vocabularies match before it samples.

## PPO, as drawn

Schulman and others 2017 (arXiv 1707.06347), on the eight attempts of the checker page. Parts: `text`, `verdict`, a `model` and its `pick` (the chance when written); `mark: given` for the critic's guess, which reads the model; `mark: minus` (verdict, guess); then, for each step, a `pick` (the chance now, read by the student with its changed weights after step 1), `mark: ratio`, `mark: limited`, `combine: all_words, mean`, and an `update` with `direction: up`. After step 3, one more reading and its ratio are a check. `tests/fixtures/method-diagrams/limited-ratio.method.yaml` is two such steps, on made-up numbers.

- **The critic** is fixed and has no update. Its guess is `given`, because the app cannot rebuild it from what is saved.
- **The average is over all the words**, as in verl (token-mean). The checker page divides each attempt by its length first, so its words count differently.
- **Not drawn:** the critic's own loss and the entropy bonus (both in equation 9), verl's rescaling of the advantages, and its second limit for a negative advantage.

## How to check

```
npx vitest run tests/methodDiagram.test.ts
node scripts/model-diagram-check.mjs --spec <method>.method.yaml --values <run>.json --app --themes light --name <label>
node scripts/model-diagram-check.mjs --spec <method>.method.yaml --values <run>.json --themes dark --name <label>-dark
```

- **`--app` is always light.** It sets the app's light colours and ignores the theme, so a "dark" shot taken with it is light. Leave it out for dark shots.

- **Display asleep:** the check's Chrome draws with Metal, which stalls when the Mac's display sleeps (seen 2026-12-01: a hang, and one black shot). Pass `--chrome` a small script that adds `--use-angle=swiftshader --enable-unsafe-swiftshader` after its own arguments. Compare only shots taken with the same renderer.

## Not done

- On page 1 (steps 6 and 10), the word "language" beside "official" is dropped from the labels at 1,500 px (the check lists dropped words as `hiddenWords`). A click still shows it.
- A method page has no "Export as one HTML file".
- A chapter cannot place a method, and a question cannot point to a step of one.
- Several values files become buttons labelled "Run", but no method has more than one yet.
