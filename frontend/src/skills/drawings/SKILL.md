---
name: drawings
description: Make a 3D drawing or diagram of anything (a machine, a cell, an AI model and its insides) as one HTML page that opens offline. Use when asked for a 3D drawing, diagram, model or interactive picture, or to change one. Covers starting, checking and building a page, the optional kit for labels, camera, steps, light and dark, and the drawing kit's shared components, which drawings reuse like packages.
---

# Drawings

A drawing is an HTML page. Write it any way you like: any scene, any light, any shader, any interaction, any library. Nothing here limits that. What follows saves you the chores that come back every time, so your thought goes into the picture.

## The three commands

```
thinkspc drawing new jet-engine --to "<...>/Reference/Concepts/<Subject>"
thinkspc drawing check jet-engine
thinkspc drawing build jet-engine
```

**new** writes a nearly blank page with the latest three.js. It is all yours to change or delete.

**check** opens the page in a hidden Chrome with no network, goes to every step in light and dark, and writes one picture each and a contact sheet with all of them. It reports script errors, words on top of each other, an empty stage, slow steps and network requests. It only reports. **Look at the sheet, then at single pictures, after every real change**: it is how you see your own work. Useful flags: `--steps 3-5`, `--themes dark`, `--size 390,844` (a phone), `--quick` (no speed test), `--press "Structure,Slices"` (press those buttons and take a picture of each), `--cover 4` (write `cover.jpg` from step 4, or `--cover <moment name>`; it is the drawing only: the kit's stage less its bar and what `avoid` names, or on a page without the kit its largest canvas). A page that names no steps: `--cover "3s"` (a time after it opens), `--cover "press Next x15"` (buttons, by their words or aria-label), or both, `"press Run, 4s"`; a cover it cannot find is said, not guessed. `--hide stage` leaves only the drawing itself in the cover (the kit's stage, or the largest canvas or svg), `--hide all` every canvas and svg, `--hide "#panel,.card"` leaves out just those. A cover alone takes one picture; add `--steps all` for the full run too. Step `0` (`--steps 0`, `--cover "as it opens"`) is the page before any step, such as a "whole drawing" view. `--press` takes a button's words, also without its number ("Set it moving" for a tab written `<span>2</span>Set it moving`), or a part of them that names one button; if a part names several, it says which and presses none. It takes any page: a path, `file://`, or an address like `http://127.0.0.1:8130`, and an address may carry its step: `page.html#step=16`.

**build** packs the page, its three.js, the kit and its data into one file that opens by double-click, offline. It says how large it is and what takes the room. A file over 20 MB is not put in the vault, because the vault syncs to every device.

**adopt** (`thinkspc drawing adopt <name or path>`) takes a finished page with no source folder and makes one, the page letter for letter, so `check` and `build` work for it; build then packs what it loads from a CDN at the version it names. It refuses, changing nothing, when it cannot tell what a page loads (a CDN link with no version, an address fetched while it runs). For a source that lost files it names, it reads them back out of the finished page.

## Where files go

```
<...>/Concepts/
  .html-parts/jet-engine/       the source, kept
    jet-engine.html             the page you edit
    drawing-kit.js              this page's own copy of the kit; you may change it
    data.json, parts.js, ...    anything else it uses
    cover.jpg                   its picture on the shelf
  <Subject>/jet-engine.html     the finished page: never edit it, build it
  <Subject>/_map.md             list it here: - [[jet-engine.html]] — one line on what it shows
```

- **Libraries** go in the import map as jsDelivr npm links with a whole version. `build` puts the same files inside. Any npm package works, not only three.js. Old pages with `<script src="three.min.js">` still build.
- **A rebuild keeps the versions** written in the page. Change one on purpose, then check every step: light and colour differ between three.js versions. For a new kit: `build --kit latest`.
- **Data**: `data.json` beside the page arrives as `window.__DATA__`. Any other file named in quotes (`'rotor.glb'`, `'sky.jpg'`, `'./parts.js'`) goes inside too.
- **Walls**: things the titles should keep off (a circle, a panel, the controls) go to `kit.labels({ ..., avoid: () => [circle, panelEl] })`, as 3D things or page elements, or as boxes to `kit.placeLabels(boxes, walls, stage)`. Titles that read as a row take `crowded: 'row'`: they step sideways a little before they move to another line.
- **Fonts**: link the npm package, as in `https://cdn.jsdelivr.net/npm/@fontsource/ibm-plex-sans@5.2.8/latin-400.css`, and the font travels with the page. A Google Fonts link stays outside.

## Loading files beside a drawing

`build` packs everything into the page, and that is the default: such a page opens anywhere, also by double-click. Keep a file beside the finished page only when it would make the page too large, or when several pages share it. Then ask for it like this, and the same page works in the desktop app, the web app and on the iPhone and iPad:
```js
const answer = await fetch('./jet-engine.body.js')      // or 'parts/rotor.json'
if (!answer.ok) throw new Error('jet-engine.body.js is not beside this page')   // 404 when it is not there
const code = await answer.text()                         // or .json(), .arrayBuffer(), .blob()
```
- **The same folder or one below it**, by a relative path. Never `..`, never from `/`, and no name with a leading dot.
- **Only `fetch`, from the page itself.** `<script src>`, `<img src>`, CSS `url()`, `import()` and a worker's own `fetch` find nothing beside the page on the web and the iPhone. For a script, fetch its text and add a `<script>` with that text; for a picture, `URL.createObjectURL(await answer.blob())`.
- **At most 20 MB a file**, 200 MB and 2,000 files while the page is open. Read only. A refused path makes `fetch` throw, with the reason.
- **Not when the page is opened as a file** in a browser: there it reaches nothing beside it, so say so in the page.

## Components: pieces drawings share

The drawing kit is a shelf of components: pieces that more than one drawing uses, like packages in a program (a table of weights, a row of tokens, a whole drawing). Each drawing holds its own copy, at the version it chose, so a finished page never changes by itself. The shelf is its own repo (`drawing-kit`, linked in the app, or `THINKSPC_DRAWING_KIT`); its `CONVENTIONS.md` is what every component keeps to.

**Look first.** Before you write a piece, see whether the shelf has it: `thinkspc drawing components`.

```
thinkspc drawing components                               the shelf: name, newest version, what it draws
thinkspc drawing add weight-table --drawing <d>           a copy in <d>; the page calls kit.weightTable({ THREE, ... })
thinkspc drawing add token-strip --new --drawing <d>      start a new one inside <d>, at version "local"
thinkspc drawing share token-strip --drawing <d>          put <d>'s copy on the shelf as the next version, committed there
thinkspc drawing update weight-table --drawing <d>        move <d> to the newest; or --page <finished page> to swap only that block
thinkspc drawing components <d>                           what <d> holds, and whether its copies were changed or the shelf has newer
```

- **A component is one script** in `components/<name>/<version>/index.js` that says `kit.component('<name>', ({ THREE, ...options }, kit) => { ...; return { object } })`. The page calls it as `kit.<name in camelCase>(options)`. Its `README.md` says its options and units.
- **Change your copy freely.** It is yours. `components <d>` then says it was changed; share it if a second drawing would want the change. Nothing is updated for you.
- **Make a component when a second drawing needs a piece,** not before. Take it out of the first drawing (`add <name> --new`, move the code in, check the pictures are the same), then `share`.
- **The page directs, the component draws**: a component makes no renderer, camera, controls, lights or step bar, and returns its words for the page to put up. That is what lets a whole drawing sit inside another. A drawing written as a component (its picture in `kit.component(...)`, its page a thin shell) can be added to another drawing like any other.
- **In the finished page** each component is one block of readable code, `<script data-drawing-component="weight-table@1" data-sha256="...">`, and the page's first line lists them.

## The kit

One script, `kit`. Use all of it, one part, or none (delete its line; check and build work the same). It never touches your scene, materials, lights, colours or render passes.

```js
const d = kit.drawing({ THREE, scene, camera, renderer, controls })
```

**Steps.** Adds previous, next, a list, arrow keys and links (`#step=3`). Counted from 1.
```js
d.step('Squeeze the air', {
  look: compressor,            // an object, a list, a box, a point, { position, target }, or a function giving one, asked after enter
  from: [1, .3, 1], fill: .7,  // which side, and how much of the stage it takes
  text: '<p>Each row of blades...</p>',
  enter(quick) { show(compressor); d.animate(1.5, k => shaft.rotation.z = k * 6) },
  leave() { },
})
d.go(3); d.go('Squeeze the air')
```
A step can be reached from any other, so `enter` sets the whole state it needs, not a change from the step before. `quick` is true when the step should arrive at once: on opening, when the person asked for less motion, and always under `check`, which takes the picture once the stage stops changing (a second at most). A looping animation is pictured wherever it is then, so when `quick`, put it at a moment worth seeing.

**Labels** keep off each other and off the controls. Put one on an object, a point, or a function returning a point.
```js
d.label(fan, 'Fan')
d.label([0, 2, 0], 'Air in', { steps: [1, 2], side: 'left' })   // top, bottom, left, right, middle
d.label(rpm, '3,000 a minute', { crowded: 'hide', className: 'small' })   // move (default), row, stay, hide
d.label([0, 1, 0], 'Rotor', { in: group })     // a point in a group: moves and hides with it (three.js's CSS2D labels do not)
const sum = d.label(cell, 'z = 0.2 + 0.4', { far: true })   // may go a long way for clear ground, with a line back
sum.move([1, 0, 0]); sum.show(false)
```
It hides when its object is hidden. Style `.kit-label`, or pass your own element instead of text.

**Camera.** `d.look(thing, { from, fill, seconds })`. A hand on the drawing stops the flight.

**Your own things over the stage** (a header, a panel): `kit.drawing({ ..., avoid: () => [header, panel] })`. Titles keep off them, every camera fit uses the part of the stage they leave free, and the cover is that part.

**Motion.** Frames are drawn only while something moves, which saves battery. Say what moves:
```js
d.onFrame((t, dt) => { blades.rotation.z += dt * speed; return speed > 0 })   // seconds; true: still moving
d.play(); d.pause()      // always moving, until told
d.draw()                 // one frame, after changing something yourself
```

**Light and dark.** `d.onTheme(dark => { skin.color.set(dark ? '#8ab' : '#357') })`. Runs now and on every change. In CSS use `:root[data-theme=dark]` with `prefers-color-scheme`, as the new page does.

**The rest.** `d.onTap(thing, hit => ...)` (a tap, not a drag). `d.onResize((w, h) => ...)`. `d.fullScreen()`. `d.setCamera(camera, controls)`. `d.still` is true when the person asked for less motion. Resize, pixel ratio and touch need nothing from you. A press or an input anywhere in the page draws one frame; a change from elsewhere needs `d.draw()`. Nothing is drawn while the stage is scrolled out of sight.

**Many things at once**, each returning one ordinary three.js object. You bring the material.
```js
scene.add(kit.beads(THREE, { at: points, size: i => r[i], color: i => c[i], material }))   // tens of thousands
scene.add(kit.rods(THREE, { between: [[a, b], [b, c]], size: .05, material }))
scene.add(kit.tube(THREE, { through: points, size: t => .1 + t, material }))
kit.setBeads(THREE, beads, { at: newPoints })
```
A point is `[x, y, z]`, a `Vector3` or `{ x, y, z }`; `at` also takes one flat list `x, y, z, x, y, z, ...`.

**Turning parts off, or using your own.** `kit.drawing({ ..., bar: false })` no controls, or an element to hold them. `render: () => composer.render()` for your own passes. `loop: false` with your own loop: call `d.update(dt)`, then render. `resize: false`, `keys: false`, `links: false`. `full: element` is what full screen shows, when your buttons sit beside the stage. The kit's styles sit in a CSS layer, so any rule you write wins.

**One part alone**, with no `kit.drawing`: `kit.fullScreen(el).toggle()`, `kit.theme().on(dark => ...)`, `kit.frames(draw)`, `kit.labels({ THREE, camera, el })` then `.add(...)` and `.layout()` each frame, `kit.camera({ THREE, camera, controls, stage })`, `kit.placeLabels(boxes, walls, stage)` for labels you draw yourself.

## A model as a part of the drawing

A model from the vault's `model-diagrams` folders, drawn by the app's own engine, made with your THREE:
```js
const gpt2 = await kit.model('gpt-2', { THREE, input: 'grass' })   // input: one of the model's prompts
scene.add(gpt2.object)          // a Group: place, scale, turn and light it as you like
gpt2.steps                      // its steps by id
gpt2.at('attention')            // where a step or a part is, in your world (a Vector3)
gpt2.highlight('attn.q')        // bring a step forward; null for none
gpt2.highlight(['attn.q', 'attn.k', 'attn.v'])   // several at once
gpt2.set({ t: 3, head: 2 })     // the engine's state: the row at work, the head in front
gpt2.values                     // its numbers for this input
```
**What `highlight` and `at` can name**, all by the model file's own ids (`gpt2.spec` holds them):

| Call | Lights |
|---|---|
| `highlight('attn.q')` | one step, opened up: its numbers' lines, and its table of weights |
| `highlight(['norm1', 'attn', 'add1'])` | everything in the list, each where it stands, nothing opened up. In a list an op's id (`attn`) is all of its steps; alone it is its first |
| `highlight('tokens_in')` | the token numbers, a column of blocks before the tables, and the line to the row the chosen one picks |
| `highlight('embed.out')`, `highlight('position')` | one of the two tables: the token's or the place's (`'position.rows'` is the same). `'embed'` is both, and the add |
| `highlight('mlp.pre')`, `highlight('mlp.bend')` | the layer without its bend, or the bend alone. `'mlp.act'` is both |

Halves and `tokens_in` go in a list too. `at` takes the same ids, one at a time (`tokens_in` is a place even while its blocks are not drawn). An id the model does not have throws in `highlight` and is null in `at`. Each `highlight` replaces the last. A page built before 2026-12-23 needs `build` again for the list, the halves and `tokens_in`.

Write the name and the input out in the call: build looks for them and packs in only the model and the inputs named (a few hundred KB for GPT-2). The model's files are read where the app reads them: in the vault, or in the linked code folder its page names. Colours follow the kit's theme; give any of them your own as `--model-<token>` (`--model-c1`, `--model-tile`, ...). It runs on three.js 0.128 and later.

Just the numbers, with no three.js (an older page, a chart): `kit.modelNumbers('gpt-2', 'grass')` gives `{ spec, input, values }`. Without the kit they are in the built page as JSON: `document.querySelector('script[data-drawing-model="gpt-2"]')`, holding the spec and each input's values file as it is on disk.

## A model that answers what the reader types

Ask one question and be told where the answer came from. The kit tries the model inside the page, then a server already running on this computer, then the answers recorded at build. It never makes one up.
```js
const answers = kit.answers({
  server: { url: 'http://127.0.0.1:8130', command: 'interp/app/run.sh',        // the one command that starts it
    ask: async (input, url) => (await fetch(url + '/api/run', { method: 'POST', body: JSON.stringify(input) })).arrayBuffer() },
  record: [{ a: 'What is 4 + 3?' }, { a: 'What is 6 * 3?' }],                  // build records these, once
  store: { shrink, grow, lost: 'numbers kept as 16-bit floats: ...' },          // optional: how to keep them smaller, and what that loses
})
const { answer, from } = await answers.ask({ a: 'What is 4 + 3?' })            // from: 'page', 'server' or 'recorded'
```
- With nothing live, an unrecorded question throws an error whose message names the command and lists what is recorded. A quiet line shows the command to copy (`line: false` to draw your own, `line: element` to put it there). It is `.kit-answers-line`, and any rule of yours moves or restyles it.
- The server is looked for when the page opens and when the reader comes back to it, never on a timer. `answers.on(live => ...)` tells you when that changes.
- `build` records the inputs on `record` that are not recorded yet, from the live source, into `<name>.answers.gz` beside the page, and packs them in. `--again` records them all afresh. It prints the size and what the storage lost. Nothing a drawing puts in the vault may pass 20 MB: which answers to keep is yours to choose.

## A server for a model too big for the page

Thinking Space never starts or stops a server. The page says what it needs (`server.url`, `server.command`), and the person runs it. Make that easy:
- **One command** that starts it, and opens nothing else. **This computer only**: listen on 127.0.0.1.
- **Says when it is ready** (a line, and an answer at its address), and is **safe to run twice**: if one already answers, say so and stop.
- **Stops by itself** after a while unused (say 30 minutes with no request), so nothing runs forgotten.
- **Says which weights it runs**: an `/about` answer with the model's name and its checkpoint's sha256, and give `server.about` to `kit.answers`, so recordings carry it.
- **Lets the drawing read it, and nothing else.** A page opened from a file asks with `Origin: null`; in the desktop app with `Origin: ltm-app://page-<letters and digits>`. Answer only those:
```python
import re
OK = re.compile(r"^(null|ltm-app://page-[0-9a-f]+)$")
def allow(handler):                       # call before end_headers(), and answer OPTIONS with it too
    origin = handler.headers.get("Origin", "")
    if OK.match(origin):
        handler.send_header("Access-Control-Allow-Origin", origin)
        handler.send_header("Access-Control-Allow-Headers", "content-type")
        handler.send_header("Vary", "Origin")
```
Never `*`: any web page the person visits could then read the server. Inside the app's web version a page cannot reach the computer at all; there it uses its recorded answers.

## A small model inside the page

A plain transformer (LayerNorm blocks, rotary positions, a GELU MLP, tied tables; Learn-AI's `math-world/model.py`) runs in the page, in a worker, so drawing never waits:
```js
const net = kit.transformer({ name: 'maths-30m', weights: 'Learn-AI:math-world/data/runs/maths-30m/final.pt' })
if (await net.ready()) {                                   // false when this page carries no weights
  const more = await net.generate(ids, { end: 1, max: 100 })  // greedy
  const t = await net.forward(ids, ['mlp', 'head_out', 'pattern', 'resid', 'lens'])   // everything inside, per layer
}
```
Give it to `kit.answers` as `model: { ready: net.ready, ask, about }` and the page needs no server. The weights never go in the vault: `thinkspc drawing build <name> --standalone` reads the checkpoint from the linked code folder, read only, and writes a page with the model inside outside the vault (Downloads, or `--to` a folder outside it). In the desktop app the same page asks the person once, in the app's own bar, and after a yes the app hands it the weights: write the `weights` line as above and `net.ready` turns true then (a no leaves the page on its server or recordings). They travel as 16-bit floats, half the room; say so where numbers are compared. Work you do on the main thread between steps (sorting, sums over many arrays) should let the page draw: `await new Promise(r => setTimeout(r))` now and then.

## Telling others what is in it

The app and `check` ask the page for its moments: the places worth going to. Steps, views, and points in a timeline are all moments. The kit fills this in from your steps. Without the kit, or with no steps, write it by hand; every field is optional, and a page without it works in full.
```js
window.drawing = {
  moments: [{ name: 'Structure' }, { name: 'Function' }, { name: 'The tour' }],
  now: 1,                          // the one on now, 0 for none
  go(moment) { },                  // a number from 1, or a name
  setTheme(theme) { },             // 'light' or 'dark'
}
```
When the moment changes, tell the app: `dispatchEvent(new Event('drawing-moment'))`, and keep `#step=<n>&theme=<t>` in the address if you can, so a link opens where you were. The kit does both. The app reads only a step and the names, at most 200 names of 80 characters, and shows them as plain text.

**Details: the words, beside the drawing.** Instead of text under the canvas, a page can give its words as data, and whoever shows it lays them out: the app in its side panel (desktop), the kit in a panel of its own in the page (a file, the web app). The drawing keeps the whole page until a thing is tapped or Details is pressed. With the kit:
```js
d.step('The cell', { look: cell, detail: 'Red cells carry **oxygen**. See [the protein](#thing=hb), or [step 9](#step=9).' })
d.detail(hemoglobin, { id: 'hb', title: 'Hemoglobin', text: 'Four chains...' })   // tapping it shows this
d.details([{ title: 'Overview', text: '...' }, { title: 'Words', text: '| plain | standard |\n|---|---|\n| spool | nucleosome |' }])
```
By hand: put `detail` on your moments and `details: { things: [{ id, title, text }], sections: [{ title, text }] }` on `window.drawing`, set `shown` to a thing's id and dispatch `drawing-detail` when one is tapped, then call `kit.panel()` (load `drawing-kit.js` before your own scripts) for the panel in the page; it sets `--drawing-panel` to its width, so `padding-right: var(--drawing-panel, 0px)` keeps your drawing beside it. The text is Markdown: paragraphs, bold, lists, tables. No HTML, no pictures; the only links that work are `#step=N` and `#thing=id` (a hovered thing link calls your `show(id)`). Limits: 300 things, 40 sections, 8000 characters a text, 200 000 in all; past one, no details are shown.

**Opening a topic in the Textbooks tab.** A page runs shut off from the app, so a link to a vault page leads nowhere. It may ask for a topic by the name of its page:
```js
link.onclick = () => parent.postMessage({ open: 'how-attention-works' }, '*')
```
Send exactly that: one key, a page's name with no folder, `.md`, `#` or address. The tab opens the chapter that places that topic, at the topic; Back returns to the drawing. A name no chapter places does nothing. It works only on the reader's own click in the page, and at most twice a second. Nobody answers when the page is open as a file, in a browser or from the app's own file list (full size from the Textbooks tab does answer), so say the page's name in the link's words, and in a file use an ordinary link (`location.protocol === 'file:'`).

## What made the good pages good

- They show one real thing, followed all the way, and the order of the steps is the explanation.
- The shapes come from real data where it exists (a solved structure, a measured curve, a model's weights), and the page says what is measured and what is drawn by hand.
- You can see where you are: a way back to the whole, and sizes written beside things.
- Something can be changed (a gene, a speed, a load), and the change can be followed to its end.
- Someone looked at every step, in both themes, and fixed what was ugly.

## If it goes wrong

- Blank under its buttons in a person's Chrome: 3D graphics are switched off there after a crash. Quitting Chrome fully and opening it again is the cure.
- `check` says it drew in software: the computer's display was probably asleep. They are right, only slower, and speed is not measured.

## Send back what you solved

A piece the next drawing could use goes on the shelf as a component (`thinkspc drawing share`, above). If you solved a chore that every drawing has (not a look, a chore), it can join the kit itself. Create an organizer task with `thinkspc organizer.node.create --type task --projectRoot lifeblood_systems/thinkingspace.ai --parentKey development-agent-operations --title "Kit: <the chore>" --description "<what it does, and the path of the page that has it>"`.
