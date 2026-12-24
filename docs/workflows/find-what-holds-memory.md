# Find what holds memory

**Use when:** the app is heavier than it should be, grows over the day, or keeps the fans on, and nobody knows why. It ends with a named cause, a mend and a check that keeps it mended. The rules a change must keep are in [ENERGY.md](../contracts/ENERGY.md), "Memory"; what was found so far, with numbers, in [weak-computers.md](../reference/blocks/weak-computers.md).

This way of looking took the app from 728 MB to 423 MB at rest, minutes after a start, in one day (2026-12-24). The order is what made it work: each step is dearer than the one before, so stop at the first that names the cause.

## 1. Say which process, and in which moment

```bash
cd frontend
node scripts/live-memory.mjs watch --every 20 --out /tmp/memory.log    # the installed app, from outside; changes nothing
```

It adds up macOS's own count, the number Activity Monitor shows: `main`, `graphics`, `page`, `other`. Leave it running while the person works.

Three moments, three numbers; never compare one with another:

| Moment | What it tells | How |
|---|---|---|
| at rest | what is kept | nothing touched for a minute, the same number of minutes after a start on both sides |
| the seconds of a switch | what is made to be thrown away, and the drawing of a new page | up to 1 GB more, gone in 20 seconds: a peak is not a leak |
| after an hour, after a day | what grows | the lowest points of the log, not its peaks |

## 2. The hidden app, on made-up data

`npm run look:app -- weigh places` (or `rest`, `use`, `start`): [see-it-on-screen.md](see-it-on-screen.md). It needs nobody's yes and can be run a hundred times. Go through the places in turn, five rounds, and compare round 5 with round 2: what still climbs is kept by something. `weigh start --vault real` has the notes and sessions of years.

Most causes show here. When the installed app is heavier than this one, go on.

## 3. The installed app, from inside

Some causes need real data, real use or macOS's own fonts and screen. **Ask the person first**: the app is closed and opened again, and while it is open this way any program on the computer can read and steer it. Only look: go from place to place; never type, save, send or delete in it.

```bash
osascript -e 'tell application "Thinking Space" to quit'
until ! pgrep -f "Contents/MacOS/Thinking Space" >/dev/null; do sleep 1; done   # opened too early, it does not start at all
open -a "Thinking Space" --args --remote-debugging-port=9333 --remote-debugging-address=127.0.0.1

node scripts/live-memory.mjs go 5 8 /home-canvas /thinking-space /settings   # rounds, seconds in each, places
node scripts/live-memory.mjs made 20 /home-canvas                      # who allocated, what was thrown away included
node scripts/live-memory.mjs dump /tmp/dump.json                       # Chromium's account of each process
node scripts/live-memory.mjs snap /tmp/page.heapsnapshot               # for DevTools, Memory
```

**Afterwards, always:** quit it, wait, open it the plain way, see that nothing answers (`lsof -nP -iTCP:9333`), and delete the dumps and snapshots. A snapshot holds the text of the person's notes: it never goes into the vault, the repository or anywhere online.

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

**Then prove it, one change at a time.** Switch the suspect off and measure; if the number does not move, it was not the cause, and that is written down as well ("not the cause, each tried"). A change that sounds right and moves nothing is taken out again. In step 3 a suspect can be tried in the running page from its console, before any code is written.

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
- One reading is no measurement. Two versions are compared in the same places, in the same order, after the same minutes; twice, when the difference is under 30 MB.
- The app being in use while you measure "at rest": ask, or look at the processor time in `ps`.

## Checks before saying it is done

- The cause has a name and two numbers, before and after, from the same moment.
- A check failed with the mistake planted, and passes now. `npm run check` passes.
- The installed app is open the plain way, and the dumps are gone.
