# UI Styles Contract (Enforced, 2026-12-16)

Every screen uses the app's named styles. A colour, font size or shadow is
chosen once, in `frontend/src/index.css` (the variables) and
`frontend/tailwind.config.js` (the names), and screens use the names.

## Why

Most of the app was styled one value at a time: `text-zinc-500` here,
`text-[12.5px]` there, a hand-tuned `shadow-[…]` somewhere else. Each choice
was fine on its own; together they are why screens feel slightly unrelated,
and why a theme (Kraft, Ink, the Settings colours) changes only part of the
app. Two code surveys in December 2026 counted thousands of these, and found
that `--destructive` was used by about 230 classes before it existed, so
error text rendered with no colour at all.

The look itself is not what this contract fixes. It keeps today's look and
makes it one look: once every screen reads the names, changing the look is a
change to one file.

## The names

| Need | Use | Not |
|---|---|---|
| text, secondary text | `text-foreground`, `text-muted-foreground` | `text-zinc-500`, `text-gray-600` |
| surfaces | `bg-background`, `bg-card`, `bg-muted`, `bg-accent` | `bg-zinc-100`, `bg-[#f5f5f5]` |
| lines | `border-border` (the default), `divide-border` | `border-gray-200` |
| error, success, warning | `text-destructive`, `text-success`, `text-warning`; soft fills `bg-success/10`, borders `border-warning/30` | `text-red-600`, `bg-emerald-50`, `border-amber-300` |
| current, live, or the one picked | `text-info`, `bg-info/10`, `border-info/30` | `text-sky-700 dark:text-sky-400`, `bg-sky-50` |
| font size | `text-micro` 10px, `text-caption` 11px, `text-label` 12px, `text-body` 13px, `text-title` 15px, `text-heading` 20px; Tailwind's `text-lg` and up for larger | `text-[11.5px]` |
| shadow | `shadow-hairline` (a 0.5px edge), `shadow-edge` (a sidebar's side), `shadow-float` (a popover), `shadow-modal` (a dialog), or `shadow-sm` / `md` / `lg` | `shadow-[0_6px_24px…]` |

Half-pixel sizes go to the nearest step. When a step really is missing, add
it to `tailwind.config.js` and to this table; do not write a one-off.

Deliberate palettes (tag colours in `tagBlock.ts`, chip colours in
`chipColorBlock.ts`, chart series) are many colours on purpose. They stay in
their own files and are the exception, not a pattern to copy.

## The check

`frontend/tests/styleDrift.test.ts`, part of `npm run check`, counts five
kinds per file: fixed greys, fixed status colours, pixel font sizes, hex
values and one-off shadows (`frontend/scripts/style-drift.mjs`). It compares
them with `frontend/tests/styleDriftBaseline.json`:

- **A count rose, or a new file has any:** use the names above.
- **A count fell:** run `npm run style:tighten` in `frontend/` and commit the
  baseline, so the count cannot creep back.

The baseline only goes down. Never raise it to make a change pass. Do not
add a file to it by hand either. The private folder
(`personal_extension/thinkingspace-personal`) is a separate repository and is
not counted here: it has its own guard and baseline in its `tests/`, run by
the same `npx vitest run` (`style-drift.mjs --root <folder> --baseline <file>`).

`npm run style:drift` prints the totals and the files with the most.

`npm run style:migrate -- --write` does the swaps that keep the look by
itself: the six named pixel sizes, and a fixed grey, status colour or shadow
that comes with its own dark partner in the same class string
(`text-zinc-500 dark:text-zinc-400` becomes `text-muted-foreground`). What it
leaves (a lone grey, an odd size such as `text-[10.5px]`) changes how dark mode
or a theme looks, so a person picks the name. `--judged` applies the names
picked once for every screen (2026-12-17): a lone grey by its shade (400 is
`muted-foreground/70`, 500–600 `muted-foreground`, 700–900 `foreground` at
80/90/100), the black selected pill as `bg-foreground text-background`,
status text and soft fills as `success`/`warning`/`destructive` with their
alpha, a pale box (`bg-red-50`) as `/10`, a half-pixel size to the nearest
name. It leaves solid status dots, links (sky/blue), the hand-tuned macOS hex
greys and sizes with no near name. Pass a folder to run it on the private
repository.

`cn()` (`frontend/src/lib/utils.ts`) must know every named font size and
shadow, or tailwind-merge reads `text-body` as a colour and drops it beside
`text-muted-foreground`. A new name goes in `tailwind.config.js` and in `cn()`;
`frontend/tests/cnNamedStyles.test.ts` fails until both have it.
