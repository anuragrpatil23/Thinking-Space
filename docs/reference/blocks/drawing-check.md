# The drawing checker, and drawings with many labels

Part of the [key blocks reference](README.md). **Open when:** touching `thinkspc drawing check`, the headless Chrome under it, or how the kit's labels and steps serve a page that was not written for the kit. The kit itself: [drawings.md](drawings.md).

## What it looks at

- It opens the page with the network off, so what it sees is what an offline reader sees. A page given by address keeps its network, and requests to its own server are reported as a fact.
- Pictures are taken with reduced motion, then speed is measured once with motion allowed. Light and dark run side by side in two Chromes.
- **Words on each other** are found line by line, and so are words hidden under another label's box: the gene page's overlaps were of the second kind, where no letters meet.
- **An empty stage** means almost every pixel is one colour with the words hidden. A dark picture with faint lights passes; constant motion is not a fault.
- **A Mac that falls asleep during a check** (a closed lid does it every minute or so) is not a page that hangs: time limits count only time awake. After 12 waking seconds without a picture, which a sleeping display can cause, the check starts again in software and says so.
- **What it did not see is said too** (2026-12-22): a page that names no steps gets a list of its buttons, for `--press`; a script that did not load is named, because the drawing is then missing or part missing; and a border round the stage does not count as something drawn, which had let a blank stage pass.
- **Every wait has a limit.** A connection to a Chrome just started now and then never opens; the check once waited on one for good. It is tried three times, then said (`openSocketBlock`).
- WebGPU is noticed by a small script run before the page. Asking the canvas for a context made a page look as if it used WebGPU when it had drawn nothing.

## What moving 21 older pages onto the kit asked for (2026-12-22)

Most had their own loop, step list, camera flight and labels, laid by hand. What was missing in the kit, and is there now:

- **`label(..., { in: group })`**: three.js's own CSS labels ignore a hidden parent, so words of hidden parts stayed on screen. A point in a group is held by an empty object there, so it moves and hides with the group.
- **`label.move(at)`**, for words that follow something. Moving it to where it is asks for no frame; else a page that says it every frame never rests.
- **`far: true`** on a label: words that read on their own may go past a caption's 168 px, with a line back.
- **`look` as a function**: worked out on arrival, after `enter`, and again on resize, for a step that builds its own scene.
- **`full`**: what full screen shows, when the page's buttons sit beside the stage and not in it.
- **A frame after a press or an input anywhere in the page**, so old controls work without a call, and none while the stage is scrolled out of sight ([ENERGY.md](../../contracts/ENERGY.md)).
- A label's place is set on the element, so a page that sets `className` does not lose it.

A page with hundreds of numbers on its tiles keeps those fixed (`crowded: 'stay'`) and lets only titles, notes and sums move, with the grids given as `avoid`. Letting all of them move put headings beside the wrong table.
