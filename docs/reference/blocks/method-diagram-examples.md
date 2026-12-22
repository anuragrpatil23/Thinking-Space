# Method diagrams: three methods, and why they are drawn as they are

Part of the [key blocks reference](README.md). **Open when:** writing or changing a method file for reinforcement learning with a checker, with or without a critic and a limit, or for a teacher that marks the student's words. A change to the code rarely needs this.

The format and its parts are in [method-diagrams.md](method-diagrams.md). Each method below has the same wiring as a fixture in `frontend/tests/fixtures/method-diagrams/`, on made-up numbers.

## Reinforcement learning with a checker

Fixture: `checker-score.method.yaml` (without `chances`). The plain form in Shao 2024, drawn as a score to raise.

The parts: `text` (by the student) to `verdict` to `standing`, with `share` beside it; `model` to `chances` to `pick` to `mark: log`, whose mean per attempt is kept for later; then `mark: scale` by standing, `combine: words, mean`, `combine: attempts, mean`, and an `update` with `direction: up`. Then a second reading, beside the first.

- **Why this sum is enough for a first step.** While the student is still the model that wrote the attempts, and is also the fixed reference, each chance ratio is 1, its limit does nothing, and the reference term has no slope. Equation 20 in the paper is then standing / length times the slope of ln(chance), averaged over attempts. Later steps on the same attempts need the ratio, which the parts do not draw.
- **The standing.** The paper gives (score - average) / standard deviation without saying n or n - 1. The page uses n - 1 (`spread: sample`), as TRL does, and leaves out TRL's added 0.0001 because the paper has none (TRL's main branch, read 2026-12-01).
- **`share` is for seeing, not for the sum.** The same division happens inside the mean over words, so nothing reads `share`.
- **Sampling.** Attempts are drawn at temperature 1 with no filter or penalty, so the chance a word was drawn with is the model's own. With a filter or a penalty it is not, and the page would have to say which one is trained on.

## A teacher marks the student's own words

Fixture: `teacher-fixed.method.yaml`. The standard form in Ko 2026 (arXiv 2603.11137, equation 1), for one attempt and a first step, as a score to raise.

The parts: `text` (by the student); a `model`, `chances` and `pick` for the student and then for the teacher; `mark: log_ratio` (the teacher's pick, then the student's); `mark: log` of the student's pick; `mark: product` of those two; `combine: words, mean`; an `update` with `direction: up`; then a second reading by the student. Two more log-scale picks of `</think>`, the student's and the teacher's side by side, show the chance of closing the thinking at every place, whatever was written.

- **What the slope flows through.** The mark is a fixed number, so only ln(the student's chance) has a slope, and no word's mark is added to earlier words. The slope of the whole difference between the two models' chances over the vocabulary is another form and is not drawn. The saved top words could not rebuild it, so it would be `rule: given`.
- **The clip.** Li 2026i (arXiv 2609.37326, equation 1) clips each mark to between -1 and 1. No rule does this, so a clipped page would need a new one, in the description first.
- **How much a few marks carry.** Ko's "update energy" (equation 3) is mark squared times one minus the sum of the student's squared chances, over the most negative marks. The share of the sum of |mark| is a different measure. A page names the one it gives and does not compare the two.
- **Both models need the same words.** The run checks that the prompts and vocabularies match before it samples.

## A critic's guess and a limit, over several steps (PPO)

Fixture: `limited-ratio.method.yaml`, two such steps. Schulman 2017 (arXiv 1707.06347), on the attempts of the checker method.

The parts: `text`, `verdict`, a `model` and its `pick` (the chance when written); `mark: given` for the critic's guess, which reads the model; `mark: minus` (verdict, guess). Then for each step a `pick` (the chance now, read with the changed weights after step 1), `mark: ratio`, `mark: limited`, `combine: all_words, mean`, and an `update` with `direction: up`. After the last step one more reading and its ratio are a check.

- **The critic** is fixed and has no update. Its guess is `given`, because the app cannot rebuild it from what is saved.
- **The average is over all the words**, as in verl (token-mean). The checker method divides each attempt by its length first, so its words count differently.
- **Not drawn:** the critic's own loss and the entropy bonus (both in equation 9), verl's rescaling of the advantages, and its second limit for a negative advantage.
