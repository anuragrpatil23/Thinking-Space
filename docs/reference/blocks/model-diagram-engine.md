# The model-diagram engine

Part of the [key blocks reference](README.md). **Open when:** touching how a 3D model, method or training picture is mounted, rendered, themed, exported or checked, or how the page around it takes part.

To draw a model or an idea as a page of your own, that is a drawing ([drawings.md](drawings.md)): it can hold an engine model (`kit.model`) and the drawing kit's shared components. This engine is what the app uses for generated models.

The engine draws three things with one renderer and one mount: a model (`<model>.model.yaml`), one training step as a method (`<method>.method.yaml`), and a real training run. File formats are in [DIAGRAM-FORMATS.md](../../contracts/DIAGRAM-FORMATS.md). Paths here are under `frontend/`; short names ending in `Block` are in `src/services/lego_blocks/units/` unless a folder is given.

## The path from a file to the screen

| Step | Where | Rule |
|---|---|---|
| read and check the file | `modelDiagramFormatBlock`, `methodDiagramFormatBlock`, `trainingRunFormatBlock` | refuses by name; never repairs |
| expand used models | `modelDiagramComposeBlock` | see [model-diagram-compose.md](model-diagram-compose.md) |
| lay out | `modelDiagramLayoutBlock`, `methodDiagramLayoutBlock`, `trainingDiagramLayoutBlock` | pure; all three give the same `ModelDiagramSceneBlock` (plain data) |
| make the objects | `src/services/lego_blocks/units/modelDiagramObjectsBlock.ts` | the tiles, slabs, rods, lines, surfaces and circles, made with whichever three.js is passed in; shared with a drawing's `kit.model` |
| draw | `src/services/lego_blocks/integrations/modelDiagramRendererBlock.ts` | owns the canvas, camera, light and frame; decides nothing about placement. Its parts, in `src/services/lego_blocks/units/`: `modelDiagramGroundBlock` (the ground shadow), `modelDiagramLabelLayerBlock` (the words over the canvas, which may move), `modelDiagramPickBlock` (what a click meant) |
| find a model | `src/services/orchestrators/modelDiagramsOrch.ts`, `diagramDataSourceOrch.ts` | by name in any `model-diagrams/` folder of the vault, its data where its page's `code:` line says |
| mount | `src/services/lego_blocks/integrations/modelDiagramMountBlock.ts` | `mountModelDiagram(el, props)`, no framework: keeps the state, lays out, and puts the parts below together |
| the mount's parts | `src/services/lego_blocks/units/`: `modelDiagramStepListsBlock` (strip, navigator), `modelDiagramInputRowBlock`, `modelDiagramTrainingRowBlock`, `modelDiagramCardElementsBlock`, `modelDiagramPictureCardBlock`, `modelDiagramFullScreenBlock` (full screen, width, keys), `modelDiagramThemeBlock`, `modelDiagramDomBlock` | each makes its own elements, is told what to show with `update`, and asks the mount through callbacks |
| show in the app | `src/components/lego_blocks/integrations/ModelDiagramBlock.tsx` | thin React shell; imports the mount on demand |
| export | `modelDiagramExportBlock`, `integrations/modelDiagramEngineBundleBlock.ts`, `modelDiagramEnginePlugin.ts` (beside `package.json`) | the same mount as one script inside one HTML file |

The mount picks the layout by what it is given: a method file (`isMethodSpecBlock`), else a run (the `training` prop), else a model. What reads a vault, puts a drawing in a chapter and owns the page around it is the extension that uses the engine, not this code.

## Decisions

- **The look is a hand-built page's, tuned on three.js 0.128 and kept on 0.187 (2026-12-18, pending Anurag's approval of the pictures).** Newer three.js shades the same scene differently unless told not to: the lights are multiplied by pi (r155 stopped doing it), the background is given linear, and colours are set from numbers (`setRGB`), never colour text, which r152 turns linear on its own. GPT-2, Qwen, a method and a training run, every step in both themes, came out within a few pixels of the 0.128 pictures; the scene hashes did not change. The camera, the materials and the layout's spacing numbers come from that page. Two departures (2026-12-11), both for depth: colours go to the GPU linear and come back as sRGB with the lights rebalanced, and a soft ground shadow. There is no tone curve: it greyed the data's colours.
- **The ground shadow costs nothing per frame.** It is rendered once per scene into a texture and shown as one plane ([ENERGY.md](../../contracts/ENERGY.md)). Frames are requested only while something moves; `invalidate()` is the one way in.
- **Batched drawing.** Every tile of every grid is one InstancedMesh, rods are one mesh per opacity, thin lines are one line set. Adding a mesh per shape would undo this.
- **The theme is read through one probe element.** A colour token may point at the host app's own variables, so the renderer asks the browser what it resolves to. In the app, light or dark follows the page's real background, not the system setting.
- **Values load after the first frame.** The structure is drawn first; a missing or slow values file never holds up the drawing. A training run's snapshots follow the same rule.
- **Nothing is ever made up.** A bar with no saved numbers is drawn flat and marked so. `quiet: true` (a larger drawing holding the model) says it once for the whole model instead of on every bar.
- **Fonts travel inside the engine** (`modelDiagramFontsBlock`, IBM Plex as data URIs), so neither the app nor an exported page makes an outside request. The file was generated from the `@fontsource` packages, but no script in the repo writes it and only the mono package is in `package.json`.
- **One stylesheet per document, replaced when it differs.** Otherwise a hot reload leaves old rules under new markup.

## Two looks

`appearance: 'page'` is the default and what an export uses. `appearance: 'app'` is what `ModelDiagramBlock` passes. Differences that matter when you change the mount:

- **Steps.** The page look has a strip of chips. The app look has a navigator: the step in focus by name, arrows, a track with one dot per step, and the full list under the name. A scrolling rail and section tabs were both tried and rejected.
- **Numbers.** In the page look a click on a bar opens its saved numbers under the drawing. In the app a click only flies to the step; the Numbers button opens an inspector over the drawing, and the drawing is fitted again into the room left.
- **No box.** In the app the stage is widened to the whole scrolling area (`bleed()`, negative margin, kept on resize) and its edges fade. Full screen clears both.
- **Full screen fills the window, not the display**, like the app's other focus modes. The drawing moves to `document.body` while it is on. The words then wait in a side panel: a click on a block or title opens it, Notes toggles it. Escape leaves; F toggles; left and right arrows step, but only when the drawing has the keyboard or fills the window.
- **Writing a word at a time.** With `prompt_tokens` and `top_by_pass` in the values, pass k draws the prompt plus k rows. In the app the back arrow takes one word back; in the page look "Start over" goes to the beginning.

## Letting the page take part

Details a page wants to show open in the app's own side sheet (`SheetFrameBlock`). The drawing does not get a panel of its own for them: that was built once and was a second surface for something the app already had.

- `onSelection(selection)`: told whenever what is shown changes: `{ focus, input, t, sel, tokens }`.
- `choice` on `ModelDiagramBlock` (`handle.select()` on the mount): a choice made outside. Only what is given changes; a pick given as `null` is dropped. Each new object is applied once, so make a new one per choice.
- `detail: { label, keys?, kind, title, content }`: a view button named `label`. A pick under one of `keys` opens the sheet too (any pick when `keys` is absent, none when it is empty). A drawing in full screen steps back first, or it would cover the sheet.
- `TrainingInputDetailBlock` and `ModelInputDetailBlock` (both in `src/components/lego_blocks/units/`) are the two bodies in use. Each has a `…HeadBlock` function for the sheet's `kind` and `title`.

## Export

The virtual module `virtual:model-diagram-engine` builds the mount with three.js into one script the first time something imports it, in dev and in release. It sits behind a dynamic import, so it costs nothing at startup, but the release holds three.js twice: once in the mount's chunk, once inside this string. In dev, a change to an engine file drops the built script, so reload the page before exporting. Shared weight slices are stored once in the file and merged back into each input on load. Only a model can be exported; a method page has no export.

## Check a change

```
cd frontend
npx vitest run tests/modelDiagram*.test.ts tests/methodDiagram.test.ts tests/training*.test.ts tests/diagramInputDetailBlock.test.tsx
node scripts/model-diagram-check.mjs --quick                       # the gpt-2 fixture, every step, both themes
node scripts/model-diagram-check.mjs --spec <x>.model.yaml --values <input>.json --name <label>
node scripts/model-diagram-check.mjs --run <a run's picture folder> --quick
python3 scripts/model-diagram-diff.py tests/.model-diagram-check/<label>   # after a --ref run
```

- The check draws in a headless Chrome, shoots every step, lists label overlaps, and without `--quick` measures frames. `--steps 0,24`, `--themes dark` and `--size 920,700` narrow it. Output goes to `frontend/tests/.model-diagram-check/<name>/`, which is not committed.
- **Give the diff script its folder.** Its built-in default is an older location that the check no longer writes to.
- **`--app` shots are always light.** It stands in the app's light colours and ignores the theme, so leave it out for dark shots.
- **When the Mac's display sleeps**, the check's Chrome can stall (it draws with Metal). Pass `--chrome` a small script that adds `--use-angle=swiftshader --enable-unsafe-swiftshader`, and compare only shots made the same way.
- The mount has no unit test: the check script is its only automatic look. Judge the result by eye too.
- For performance, the reference point is Qwen 3.5 9B through its 55 steps: 8.7 ms average frame, 9.3 ms at the 95th percentile (Chrome, 120 Hz, 2x pixels, 2026-11-26).

- **How wide the stage is:** the page area it scrolls in, past the text column. Where something stands beside the text (a contents list), mark the column `data-diagram-bounds` and the stage keeps to it.
