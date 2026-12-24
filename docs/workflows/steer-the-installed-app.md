# Steer the installed app

**Use when:** something shows only in the person's own app, with their data, their fonts, their screen and hours of use: it is slow, heavy or looks wrong there, and the hidden app on made-up data ([see-it-on-screen.md](see-it-on-screen.md)) does not show it. You then go through the real app yourself, ask the page questions and try a mend in it before writing any code.

Try the hidden app first. It needs nobody's yes, can be broken, and shows most things.

## 1. Ask

The app is closed and opened again, twice, and cannot well be used meanwhile. While it is open this way, any program on this computer can read and steer it. Say both in a sentence and wait for a yes. A yes given to one session is not a yes for another.

## 2. Open it, look, close it

```bash
cd frontend
node scripts/live-app.mjs open                       # quits it as the menu does (what was typed is saved), opens it with a port
node scripts/live-app.mjs places                     # where it is, and every place the side rail leads to
node scripts/live-app.mjs visit home-canvas "tab/plants@Today@see:Water" --out /tmp/live    # goes there, step by step, a picture of each
node scripts/live-app.mjs js "document.querySelectorAll('canvas').length"                   # asks the page
node scripts/live-app.mjs close                      # ALWAYS at the end: opens it the plain way and says whether the port is shut
```

The steps are those of `npm run look` ([see-it-on-screen.md](see-it-on-screen.md), "Steps"). Memory, process by process, and who holds it: [find-what-holds-memory.md](find-what-holds-memory.md).

**Try a mend before writing it.** What `js` changes in the page lasts until it is loaded again, so a suspect takes a minute instead of a build:

```bash
node scripts/live-app.mjs js "document.head.insertAdjacentHTML('beforeend', '<style id=try>svg text { text-rendering: geometricPrecision }</style>')"
node scripts/live-app.mjs js "document.getElementById('try').remove()"
```

Measure or look, take it out, look again. Only what changed something both ways is the cause.

## 3. What is not done in it

It is the person's real vault, with their real accounts.

- Nothing is typed, saved, sent, moved or deleted. `visit` refuses `type:` and `drop:`. Before a click, know what it does: a place, a tab or a menu, never a button that acts. `js` only reads, or changes how the page looks; it never calls what writes.
- Pictures, answers and snapshots hold private notes: a temporary folder, never the vault, the repository or anything online, and deleted afterwards.
- If the app does not quit by itself, stop and say so. It is never ended by force: something in it may not be saved.
- The other apps on the Mac are not touched.

## Checks before saying it is done

- `close` said "steered from outside: no", and the pictures and dumps are deleted.
- What was found is told with what was on screen and the time, and is mended and checked on made-up data, so the next person need not open the real app for it.
