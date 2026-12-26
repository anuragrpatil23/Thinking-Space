# Find what holds memory

**Use when:** the app is heavier than it should be, grows over the day, or keeps the fans on, and nobody knows why. It ends with a named cause, a mend and a check that keeps it mended. The rules a change must keep are in [ENERGY.md](../contracts/ENERGY.md), "Memory"; what was found so far, with numbers, in [weak-computers.md](../reference/blocks/weak-computers.md).

This way of looking took the app from 728 MB to 423 MB at rest, minutes after a start, in one day (2026-12-24). The order is what made it work: each step is dearer than the one before, so stop at the first that names the cause.

## 1. Say which process, and in which moment

```bash
cd frontend
node scripts/live-app.mjs watch --every 20 --out /tmp/memory.log    # the installed app, from outside; changes nothing
```

It adds up macOS's own count, the number Activity Monitor shows: `main`, `graphics`, `page`, `other`. Leave it running while the person works.

Three moments, three numbers; never compare one with another:

| Moment | What it tells | How |
|---|---|---|
| at rest | what is kept | nothing touched for a minute, the same number of minutes after a start on both sides |
| the seconds of a switch | what is made to be thrown away, and the drawing of a new page | up to 1 GB more, gone in 20 seconds: a peak is not a leak |
| after an hour, after a day | what grows | the lowest points of the log, not its peaks |

## 2. The hidden app, on made-up data

`npm run look:app -- weigh places --places /tab/<id>` opens a place five times on made-up data of a tab in use and holds it to its limit (`frontend/scripts/look-app/placeLimits.json`, or one beside the tabs' own folders). It names what is made on opening, what more is held each time and by whom, what stays, the graphics process at rest, and what never comes to rest. A limit goes down by itself when a place became lighter: commit it. Lighter graphics are only told, because some hours are lighter for all places at once. `weigh rest`, `use` and `start` look closer: [see-it-on-screen.md](see-it-on-screen.md). It needs nobody's yes and can be run a hundred times. `weigh start --vault real` has the notes and sessions of years.

Most causes show here. When the installed app is heavier than this one, go on.

## 3. The installed app, from inside

Some causes need real data, real use or macOS's own fonts and screen. **Ask the person first**, and keep to [steer-the-installed-app.md](steer-the-installed-app.md): what may be done in it and what not.

```bash
node scripts/live-app.mjs open
node scripts/live-app.mjs go 5 8 /home-canvas /thinking-space /settings   # rounds, seconds in each, places
node scripts/live-app.mjs made 20 /home-canvas                            # who allocated, what was thrown away included
node scripts/live-app.mjs dump /tmp/dump.json                             # Chromium's account of each process
node scripts/live-app.mjs snap /tmp/page.heapsnapshot                     # for DevTools, Memory
node scripts/live-app.mjs close                                           # always; then delete the dumps
```

A snapshot holds the text of the person's notes: it never goes into the vault, the repository or anywhere online.

## 4. From the number to the cause

| What you see | Look at |
|---|---|
| the page's heap climbs with each round | two snapshots, compared: which kind of object is new, and who holds it. Often a cache without an end, or a small piece cut out of a large text, which keeps the whole text |
| the page climbs and its heap does not | `dump`: Chromium's own parts. The count of font sizes was found here, and in no snapshot |
| the page jumps on opening a place and falls again | `made`: the same thing parsed or built twice |
| graphics is high at rest | a layer that stays: `translate3d`, `will-change`, a canvas, an entrance that never ended. `footprint -v -p <pid>` lists every surface with its size |
| graphics is high while something small moves | a round, blurred or fading box around it; then what never comes to rest |
| main climbs | what each request leaves behind: whole files read for a few lines of them |
| all of it is busy at rest | `weigh rest`: timers, frames, files and requests by name |

**Then prove it, one change at a time.** Switch the suspect off and measure; if the number does not move, it was not the cause, and that is written down as well ("not the cause, each tried"). A change that sounds right and moves nothing is taken out again. A suspect can be tried in the running page before any code is written (`live-app.mjs js`). What a switch of Chromium's would change is tried with `room.open(['--the-switch'])` in the hidden app (`frontend/scripts/look-app/copy.mjs`).

## 5. Keep it mended

1. A test that counts the work (parses, sizes, objects, requests), never seconds or megabytes: those move on a busy Mac. See `tests/fontSizesStayFew.test.ts`, `tests/notePathsStayOneList.test.ts`.
2. Can the mistake be seen in the source? Then a rule in `frontend/scripts/heavy-code.mjs`, which holds personal tabs too.
3. Plant the mistake again and see the check fail. A check that never failed proves nothing.
4. The cause and its two numbers in [weak-computers.md](../reference/blocks/weak-computers.md), and the rule, if it is a new one, in ENERGY.md.
5. The person sees no difference: pictures before and after with `npm run look -- compare`.

## What has misled us

- `footprint` prints KB for small processes and MB for large ones. Read without the unit, a helper of 9 MB was a page of 8.8 GB.
- Every helper's arguments name the others' features, so finding "Renderer" in them finds the graphics process too. Go by `--type=`.
- Electron's own figure (`app.getAppMetrics`) leaves out nearly all of the graphics.
- An invisible thing costs as much as a visible one, and one that is `display: none` nothing.
- Every change of place takes the graphics process from 130 to 520-770 MB (Home 1,050) for about six seconds. It is Chromium's own: 470 with nothing drawn on the page, and no switch but drawing on the processor changes it (2026-12-24). Do not hunt it again. It is given back in steps, the last some 36 s after the last drawing: weigh the graphics after that.
- One reading is no measurement. Two versions are compared in the same places, in the same order, after the same minutes; twice, when the difference is under 30 MB.
- The first reading at rest looks like the whole truth. On 2026-12-24 it said 423 MB, and ten minutes later, in use, the same app stood at 1,000. Say which moment a number is from.
- The app being in use while you measure "at rest": ask, or look at the processor time in `ps`.

## Checks before saying it is done

- The cause has a name and two numbers, before and after, from the same moment.
- A check failed with the mistake planted, and passes now. `npm run check` passes.
- The installed app is open the plain way, and the dumps are gone.
