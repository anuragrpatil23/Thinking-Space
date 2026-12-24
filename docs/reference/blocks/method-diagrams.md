# Method diagrams: a training step, or several in a row, drawn

Part of the [key blocks reference](README.md). **Open when:** adding or changing a part kind, the method file format, its checker, or where a method's parts stand.

A method diagram draws what happens around a model's pass when the model is trained. It uses the model engine's renderer, mount and look ([model-diagram-engine.md](model-diagram-engine.md)) with its own format, parts and layout. A training run's picture is a method diagram too ([training-picture.md](training-picture.md)). Three methods in full, and why they are drawn as they are: [method-diagram-examples.md](method-diagram-examples.md).

Files, all pure, in `frontend/src/services/lego_blocks/units/`:

| File | Holds |
|---|---|
| `methodDiagramFormatBlock` | the types, the parser, and the checker that works every derivable number out again |
| `methodDiagramLimitBlock` | the limited mark's sum, for the checker and the drawings; it imports nothing, so the two make no circle |
| `methodDiagramRegistryBlock` | every part kind as one entry: what it gives and reads, its size, drawing, card, numbers |
| `methodDiagramWordKindsBlock` | the eleven kinds drawn on the words of a text |
| `trainingMethodForwardKindsBlock`, `trainingMethodSurfaceKindsBlock`, `trainingMethodBackKindsBlock` | the nine kinds and the other drawings a training run adds |
| `methodDiagramPartsBlock` | what the entries share: the field of words, how numbers are written, the source and context types |
| `methodDiagramEquationBlock` | the sum a part does, written out with its real numbers |
| `methodDiagramLayoutBlock`, `methodDiagramRowsBlock` | where parts stand and the lines between them: in listed order, or in the rows the file gives |

## The rule everything follows

**A part reads only parts listed before it, and does not know which method it is in.** A new method is a new file, not new code. A new kind of part is one registry entry, plus its name in `METHOD_PART_KINDS` and in the schema, which changes first ([DIAGRAM-FORMATS.md](../../contracts/DIAGRAM-FORMATS.md)). The format asks the registry what a part gives and may read; the layout asks it for sizes and drawings. Neither holds a list of kinds.

| Kind | Shows |
|---|---|
| `question` | the first attempt's words before its first marked one |
| `text` | the words, who wrote them, which are marked, how each attempt ended. Exactly one in a file |
| `model` | one box that opens its model page |
| `chances` | the likeliest next words at each place |
| `pick` | the chance of one word at each place: the word in the text, or the one named in `word` |
| `mark` | a number per word, by `rule`: `surprise` (-ln p), `log`, `log_ratio` (ln p - ln q), `product`, `scale` (word number x attempt number), `minus` (attempt number - word number), `ratio` (p / q, two picks), `limited` (below), `given` |
| `verdict` | a number per attempt: the sum of `terms`, each a number times named inputs |
| `standing` | each verdict less the group's average, over its spread |
| `share` | an attempt's number divided by its marked words |
| `combine` | a mean or sum, `over` each attempt's `words`, the `attempts`, or `all_words` of every attempt together (one number) |
| `update` | a corner of one weight: before, slope, after |
| `world`, `held_back`, `curve`, `surface`, `landscape`, `slopes`, `slope`, `weights`, `arrows` | drawn from a training run only |

## A source, not a file

A part asks a `MethodSourceBlock` for its numbers: `values` (a values file), `run` (a training run at one step), `about()` (the whole view's card). There are two providers, `methodValuesSourceBlock` and `trainingMethodSourceBlock`, and `layoutMethodDiagramBlock` takes either. Do not copy a run's files into a values file. A part whose data is absent has no size: it stands nowhere and no line goes to it.

## Checked, not trusted

- Marks (except `given`), verdicts, standings, shares, combines and `plain` updates are worked out again, to the six digits saved. Plain updates are held to 32-bit rounding. A pick has to match the chances at its place where the word is among them. A file that does not add up is refused, by name.
- **Steps in a row.** When an update depends on an earlier one, through any of the parts it reads, its `before` has to equal the `after` of the latest such update, on the same weight and corner. Updates that do not depend on each other, such as those of two models, are not compared.
- Only the drawn corner of a weight can be checked. The rest is the run's word.
- **A values file names its run**: `run_id`, the raw output's `sha256`, `ran` (where, date), and the model in each role.
- A closed model (`closed: true`) needs a `note` saying where its text came from. Nothing inside it is drawn.

## What the file may say about the drawing

All optional; a file without them lays out in listed order, wrapping when a row is full.

- `rows`: each a list of part ids, or `{parts, direction: left}` for a row that comes back right to left. Every part that is not a side piece is in exactly one row. **The file holds no coordinates**: positions come from sizes, and a line's path from where its two parts stand.
- `side_of` with `side`: a side piece stands beside its part, in no row, and its card is shown with that part's step. Only a file with `rows` has them.
- `as`: another drawing of the same meaning. Today: text as `batch`; chances as `target` or `bars`; mark as `ladder`; model as `inside` (opens in place); combine as `tiles`; update as `sizes`.
- `line`: words on the line into a part. A step's `with`: parts it shows as its own. A step's `view`: other parts its camera takes in. Each part is in exactly one step.
- `check: true` on a step: a dashed outline that says it is not part of the loop. A loop cannot start inside one.
- `loop: {from, to, label, note}`: `label` and `note` are its only words. It never carries a measured number, so the note has to say when later steps were not run. With `rows` it starts from any part that follows an update; without, from a model that reads with the changed weights, and goes back to the first part.
- `beside: <earlier part>` on a pick, mark or combine: the two numbers in one cell, the earlier in grey, on one scale. Both must be worked out the same way. They are "before" and "after" with an arrow, unless `names` gives two other words.

## Decisions in the drawing

- **A word has the same place in every part.** The kinds laid out on words share one field, which depends only on how long the attempts are. Attempts are an axis, stacked downward, and nothing is added after a last word.
- **A peak is never averaged away.** At most 264 cells are drawn. Beyond that a cell stands for several words and shows the number furthest from where the bars start. Words are written only when a cell is one word.
- **Sums can be done by hand.** A written-out sum uses the fewest digits that make the numbers on the page come to the result on the page, up to a limit; a long sum shows its first terms, the rest as one number, and the total. A `given` mark has none, because the app does not work it out.
- **A ratio** has bars that start at 1, and is written with three decimals. All the ratios in a method share one scale, so rounding never fills a cell.
- **A limited mark** (`rule: limited`, `limit: e`) reads a ratio mark and a word number A: the smaller of r x A and c x A, where c is r kept between 1 - e and 1 + e. Its card counts the words whose ratio is past the limit, and those the limit holds (the limited product is strictly smaller). A word can be past the limit and not held.
- **A card on a given mark or a ratio** gives its range and how many words lie on each side, not how its size is shared out. A `minus` mark gets both.
- **Small numbers.** Below 0.1 a number gets two significant digits (0.029, 0.027), so two close results do not look the same.
- **Tall drawings** in listed order get wider rows once the rows add up to more than 440. The camera's far end moves out only for a view too far off for its usual 1,200; before that, the whole view of a tall method was blank and the check script reported nothing. So look at the whole view's picture.
- **The first word chosen** is the one a limit changes most, else the one with the largest mark.
- **Tiny chances** use `scale: log`. A full bar is 1, and no bar is the lowest saved chance of the same named word, rounded down to a power of ten. The drawing says both ends.
- In listed order, a line to a part more than one row down runs beside the parts, never through the rows between.
- `cut_off` is always available as a verdict input, so "a cut-off attempt scores 0" is data and not code.
- The method's regular name goes in `known_as`, under the plain `name`. Check it against the page's sources first.

## Check a change

```
cd frontend
npx vitest run tests/methodDiagram.test.ts tests/trainingDiagramLayoutBlock.test.ts tests/diagramFormats.test.ts
node scripts/model-diagram-check.mjs --spec <x>.method.yaml --values <run>.json --app --themes light --name <label>
node scripts/model-diagram-check.mjs --spec <x>.method.yaml --values <run>.json --themes dark --name <label>-dark
```

`tests/methodDiagram.test.ts` holds the word kinds' scenes to hashes in `tests/fixtures/method-diagrams/scenes.before.json`. The fixtures' numbers are made up; never use them on a page. The check script's other options and traps are in [model-diagram-engine.md](model-diagram-engine.md).
