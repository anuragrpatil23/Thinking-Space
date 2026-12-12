# Models made of other models

Part of the [key blocks reference](README.md). **Open when:** touching `kind: use` in a model file, how a used model is expanded or boxed, or how a part is cut out of a model.

A model file can use another, so a model drawn once is a part for later ones. Code, under `frontend/src/services/lego_blocks/units/`: `modelDiagramFormatBlock` (read, check, write), `modelDiagramComposeBlock` (expand, factor), `modelDiagramLayoutBlock` (`drawModelDiagramPartsBlock`, the box). All pure: whoever calls expansion reads the files and hands in `resolve`.

**A use is not a block.** A block (`blocks`, with `repeat`) says "these ops of this file run N times". A use names ops that live in another file, sets that file's sizes and binds tensors to its ports. A repeated use is expanded into an ordinary block, so the layout sees nothing new.

## In the file

All optional; a file without them reads as before.

- `params`: the axes a caller may set (left out: every axis). `inputs`: what comes in from outside (left out: what the `input` ops give out). `outputs`: what is handed back (left out: what the last op or use gives out). `modelSpecSignatureBlock` fills in these defaults.
- An op of `kind: use`, written where it runs: `model` (by name or spec path), `with` (the used model's axes, each set to a size or to one of this model's axes), `in` and `out` (this model's tensors, in the order of the used model's ports), `repeat`, `pattern`, `name`, `note`.
- The parser keeps uses apart in `spec.uses`, each with `at`: how many drawn ops come before it. `use` is therefore not in `MODEL_OP_KINDS` and has no entry in the op registry.

## What expansion does

`expandModelSpecBlock(spec, resolve, maxDepth = 8)` gives a flat spec with `parts`, or named problems. A spec with no use comes back as the same object.

- The used model's ops stand where the use stood, ids prefixed `<use id>/`; its `input` ops are dropped. Ports become the caller's tensors; every other tensor is `<use id>/<tensor id>`.
- An axis set to a caller's axis takes that name. Set to a size, it becomes `<use id>/<axis>`. Not set, it is shared when name and size both agree, else it also becomes `<use id>/<axis>`.
- The used model's steps take the place of the caller's step about the use, whose sentence is kept in `parts[].text`. For a repeated use the caller's step stays, after the block's own. With no such step, they go just before the first caller step about a later op.
- The kinds' shape rules run again on the flat spec, so a size set by `with` that breaks a shape inside the used model is named.
- `parts` is set by expansion and never read from a file.

**It refuses, by name**, rather than guess: a model that is not found; a cycle (the chain is written out); too many levels; a port count or shape that disagrees; `with` on an axis that is not there or not in `params`; an output nothing gives out; a tensor that is both port kinds; an id already taken; a repeated use of a model that has blocks of its own, or whose outputs cannot go back in as its inputs. A problem inside a used model is placed at `ops <outer> > ops <inner>`.

## On screen

`layoutModelDiagramBlock` draws the flat spec, then boxes each part. Closed, a part keeps its machinery and loses its words under one name. With a step inside it in focus it is open and only its outline stays. A part that runs over several rows is boxed row by row, because one rectangle would take in steps that are not its own. A part with nothing drawn is named in the notes, never drawn empty. The training picture puts the same glass box (`modelDiagramPartBoxBlock`) round its model.

The app's loader reads every used model first, each once, then expands. A problem gives no spec and the named problems, which the page shows: a model is never half drawn.

## Cutting a part out

`factorModelBlockBlock(spec, blockId, partName)` is the inverse: the block becomes a model of its own (`part`) and the original uses it once (`caller`, same repeat). What it hands on is what ops outside the block read; when none does, what its last op gives out. A tensor no op lists, named `<op id>.<part>`, goes with its op. Parts are made this way, not written by hand. It refuses a block whose ops are not next to each other, that has a use among them, that shares a weight with the outside, that has no input, or that has no step about any of its ops.

`tests/modelDiagramComposeBlock.test.ts` cuts every block out of each real model it can find, expands it back, and compares with the original. Three differences are expected and named in the test: the `<use id>/` prefixes; inner tensors and the use's block listed after the caller's own; and `parts`.

## Known limits

- A values file is not mapped onto expanded ids: a slice for `block/attn.out` has to be written under that id.
- A use has no block of its own to sit in: a caller's block cannot list a use among its ops.
- A block with `repeat: 1` that is cut out comes back without its block, since a use that runs once makes none.
- A size written as a number inside a used model (`[width, 24]`) does not follow `with`. The shape rules catch the cases they cover.
