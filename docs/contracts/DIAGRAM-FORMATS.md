# Diagram formats contract

**A format change is a change to the description first, then to the side that writes the file and the side that reads it.**

These formats are for what the Learn-AI generator writes (a model's real shapes and numbers) and the app's engine reads. A drawing never has to follow them: a picture of any model or idea is a drawing ([drawings.md](../reference/blocks/drawings.md)), which may use an engine model through `kit.model`.

The files Thinking Space draws models, training runs and training methods from are written in one repo (Learn-AI: `model-diagrams/modeldiagram`, `math-world`) and parsed in another (here: `modelDiagramFormatBlock.ts`, `trainingRunFormatBlock.ts`, `methodDiagramFormatBlock.ts`). Until 2026-12-10 the only agreement was a prose page in the vault (`kai-workspace/sfresearch/how/learning/model-diagrams.md`). On 2026-12-09 a run's values took three rounds of messages to load, the parser was dropping `col_ids` on attention maps without a word, and the op kinds were typed once in each repo. A drift showed up as a broken page. Now it fails a check on either side.

## The description

`docs/contracts/diagram-formats.schema.json` is the one description: every file kind, its required and optional fields, their types, the fixed lists (op kinds, part kinds, mark rules, piece kinds), and array shapes where they are fixed. It is JSON Schema (draft-07), kept to a small set of keywords that the file itself lists, so two small checkers can read it without a library.

| Kind | File | Parser here |
|---|---|---|
| `model` | `<model>.model.yaml` | `parseModelSpecBlock` |
| `values` | `values/<input>.json`; a run's `values/<step>/q<question>.json` | `parseModelValuesBlock` |
| `weights` | `weights.json`; a run's `values/<step>/weights.json` | `parseModelWeightsBlock` |
| `run`, `world`, `curve` | `run.yaml`, `world.json`, `curve.json` | `parseTrainingRunBlock`, `parseTrainingWorldBlock`, `parseTrainingCurveBlock` |
| `snapshot` | `snapshots/<step>.json` | `parseTrainingSnapshotBlock` |
| `input_table`, `input_table_index` | `input_table/<step>.json`, `input_table/index.json` | `decodeJsonInputTableBlock` (personal extension); the index is not read |
| `values_index` | a run's `values/index.json` | `parseTrainingValuesIndexBlock` |
| `landscape` | `landscape.json` | `parseTrainingLandscapeBlock` |
| `method`, `method_values` | `<method>.method.yaml`, its `values/<run>.json` | `parseMethodSpecBlock`, `parseMethodValuesBlock` |

The description also says which file is which kind (`kinds.<kind>.path`), so both sides sort a folder's files the same way.

## Rules

1. **The description changes first.** A new field, a new kind of op, a new file: add it to `diagram-formats.schema.json`, then change the writer and the parser. A field the description does not have is refused by the check, even where a parser would read past it. That is the point: the parser reading past `col_ids` is what this contract exists to stop.
2. **One source, copies by script.** The source of truth is this repo's file, because this repo is what ships. Any other repo holds a copy written only by `python3 scripts/diagram_formats.py copy <folder>`, never by hand, and `copy <folder> --check` exits 1 when a copy differs. This is the grids' convention (`kai-workspace/scripts/copy-grids.py`: the vault's `grid.yaml` is the source, the code repo's copy is written only by the copying step, `--check` says whether it is current).
3. **The fixed lists are the description's.** `MODEL_OP_KINDS`, `METHOD_PART_KINDS`, `METHOD_MARK_RULES` and `TRAINING_PIECE_KINDS` stay written out in the code, because their types are built from the literals, and a test fails unless each equals the description's list. The writing side reads its lists from its copy.
4. **The hand-written parsers stay.** A description cannot say that every id resolves, that shapes add up, or that a file belongs to its run. The parsers check those, and everything in the description too. A file has to pass both.
5. **Two checkers, held equal.** `frontend/tests/helpers/diagramFormatsBlock.ts` (ours) and `scripts/diagram_formats.py` (the one the writing side runs; standard library, and PyYAML for `.yaml`) read the same keywords and say the same words. `diagramFormats.test.ts` runs both on the same documents and fails when they differ, and, where `ajv` is installed, checks ours against a full JSON Schema validator. A keyword outside the listed set is refused by both, so neither can quietly mean something else.
6. **Do not loosen the description to make a file pass.** If a real file is refused, either the file is wrong or the format grew: decide which, and if the format grew, add the field with what it means.

## Steps of a model that are plain arithmetic

A model's code may mix rows without a module for it. Each such step is an op of its own (`smear`, `blend`) or a field on an existing kind (`cap` on an `act`, `minus` on a `blend`, `gate_max` on an attention op with a second input); [model-diagram-layout.md](../reference/blocks/model-diagram-layout.md) lists the saved numbers each reads. A learnt number is a weight tensor in `weights.json`, never a number typed into the model file; a number fixed in the model's code (a softcap's 15) is the field.

**A new kind ships here before a file with it is put where the app reads it:** an older app refuses the whole file, by name.

## Growing the method format

A new rule goes into `definitions.mark_rule` and a new field under the `parts` of `definitions.method`, together with the parser. What the description cannot say stays with the parser: `limit` is a number to the description, and the parser asks that it lies between 0 and 1 and stands on a `limited` mark only. The test checks that the two agree on every method in the vault.

## How to run the checks

```
# here: the description against the code's lists, every fixture, every real file, both checkers
cd frontend && npx vitest run tests/diagramFormats.test.ts

# anywhere, no install: one file, or every file of a model, run or method folder
python3 scripts/diagram_formats.py validate <kind> <file> [...]
python3 scripts/diagram_formats.py folder <folder> [...]
python3 scripts/diagram_formats.py kinds
python3 scripts/diagram_formats.py enum op_kind

# a copy in another repo: write it, or check it is current
python3 scripts/diagram_formats.py copy <folder> [--check]
```

The real-file test finds each model and run through its vault page's `code:` line and the repo beside this one (`tests/helpers/diagramDataFolderBlock.ts`); it is skipped where the vault or that repo is absent.

## What the writing side adds (Learn-AI)

- A copy of `diagram-formats.schema.json` and of `diagram_formats.py`, both written by `copy`.
- A test that runs `copy --check` against the Thinking Space checkout beside it, when that checkout is there.
- Its lists read from the copy (`OP_KINDS = tuple(enumeration("op_kind"))`), and `validate` called on every file before it is written.
