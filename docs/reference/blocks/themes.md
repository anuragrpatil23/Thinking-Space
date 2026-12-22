# Themes, surfaces and the charts' palette

**Open when:** making or changing a theme, picking a colour for a surface, or touching the colours of a chart, the heatmap or the note graph.

The rules are in [UI-STYLES.md](../../contracts/UI-STYLES.md). This is which name means what, and why it is built so.

## One file per theme

- `frontend/src/themes/named/<id>.css` holds everything a theme decides: every name below, by day (`[data-ltm-theme='kraft']:not(.dark)`) and at night (`.dark[data-ltm-theme='kraft']`). The two rules never apply together, so a name one of them leaves out has no value at all, and `tests/themeNames.test.ts` fails. Before 2026-12-22 a theme named what it liked and the rest fell back to Classic: Kraft's page, fills and lines were neutral greys and nothing said so.
- The night rule also matches `[data-ltm-theme='kraft'] .dark`: a piece of the page that is dark by itself (Home's sky at night) gets the theme's night, whole.
- Ink is dark in both modes (`DARK_THEMES` in `uiThemeOrch.ts`), so it has one rule, plus one for its slate text inside the shell. No other theme needs a second rule.
- Names that always follow another (`card-foreground`, `secondary`, `accent-foreground`, `input`) are worked out once in `index.css`. So are the tones of a category (`themes/tones.css`): a tag keeps its hue in every theme.

**To make a theme:** copy `named/kraft.css` to `named/<id>.css`, change its selectors and values, add its `@import` beside the others in `index.css`, and add its id, name and one line about it to `uiThemeBlock.ts`. Then `npx vitest run tests/themeNames.test.ts tests/themeContrast.test.ts tests/chartPalette.test.ts`, and look at it: `npm run look -- thinking-space settings ai-activity --theme <id>`, again with `--dark`, and with `--mac`.

## The surfaces

Values are `H S% L%`, used as `hsl(var(--card))` or by Tailwind name (`bg-card`). From the back to the front:

| Name | What it is | Use it for |
|---|---|---|
| `frame` | the window's edge and top bar, behind everything | the shell only. On a Mac it is a wash over the system's blur, `frame-wash` strong (0 to 1) |
| `sidebar` | the rail and every page's side menu | the shell and the sidebar pieces only |
| `background` | **the page** | a page's ground |
| `ground` | what white sheets lie on | a desk under pages |
| `sheet` | a white page (near black at night in Classic) | a document, a page that is one sheet |
| `card` | **a panel** on the page | a card, a list, a field |
| `band` | an opaque strip | what must cover things scrolling under it |
| `panel`, `panel-sunken` | the shell's own parts lying over the page | the command palette and phone drawer; top-bar buttons and heads |
| `raised` | **one step up** | the picked part of a switch |
| `popover` | what floats | menus, through `ltm-popover` |
| `glass` | a floating toolbar | as `bg-glass/85` with a blur |
| `muted` | **sunken**: a quiet fill | a code block, a badge, the track of a switch |
| `accent` | **hovered** | the row under the pointer |
| `tile`, `tile-foreground`, `tile-muted-foreground`, `shadow-picked-row` | **selected**, in the rail, a sidebar, the tabs | through `selectedStyleBlock.ts` |
| `selected-quiet` | **selected**, on a white panel | a list, a tree in a dialog |
| `border` | **a line** on a page | cards, rows, fields |
| `divider` | the shell's line, a whole colour with its own alpha | the shell only, which draws four shares of it (`edge`, `divider-strong`, `-soft`, `-group`) |
| `ink`, `ink-foreground` | dark in both modes | tooltips, consoles |
| `scrollbar`, `scrollbar-moving`, `explorer-guide`, `explorer-guide-active`, `explorer-icon`, `explorer-icon-quiet` | small marks, whole colours | where they are used today |

Text is `foreground` and `muted-foreground`. `primary` is the main action, `ring` focus, `control-on` what is ticked; `info`, `success`, `warning`, `destructive` are the statuses.

`card` and `panel` are two names because they differ: a card is white paper on the page, a panel is a part of the window. In Kraft one is cream and the other sand.

## See-through panels, and the Mac

- Classic's panels let the window behind them through, the others are solid: `see-through` is 1 or 0. How much is the place's business, not the theme's: `.ltm-app-shell` in `index.css` sets it for the browser and the Mac rule sets it again (less, since a light blur washes a panel out). It makes `panel-fill`, `panel-sunken-fill`, `page-fill` and `sidebar-fill`; the shell's rules paint with those.
- So a theme never names `data-ltm-surface='electron'`. It used to have to: the Mac rule set the same names with the same weight and came later, so a theme that did not name it showed grey on a Mac and nowhere else.
- The frame on a Mac cannot be seen headless. `npm run look -- … --mac` paints the Mac app's colours over a flat grey: enough to judge the wash, not the blur.

## The pictures in Settings

- `ThemePictureBlock` wears the theme's own `data-ltm-theme` and paints with `frame`, `sidebar`, `sheet` and `muted-foreground` (`settingsThemePreviewPaletteBlock.ts`), so a picture is the theme's file, drawn small. It was a second list of colours, and drifted.
- Ink and Moon still have painted-by-hand pictures (`THEME_PICTURE_UNDECIDED_BLOCK`): dark rail, light page, which the app does not draw. Once Anurag picks which gives way, delete that list; the check allows it to hold only these two.

## Charts and the graph

- `services/lego_blocks/units/chartPaletteBlock.ts` is the one place: the quiet parts (`chartPartsBlock(isDark)`: `axis`, `label`, `grid`, `hover`, `empty`, `rest`, …), the projects' hues (`CHART_SERIES_BLOCK`), the kinds of work (`CHART_KINDS_BLOCK`), the heatmap's scale (`HEATMAP_SCALE_BLOCK`) and the graph (`graphColoursBlock(isDark)`).
- They are not a theme's: a project is the same amber in Kraft and in Moon, or a person would learn their projects again with every theme. They are plain values because a canvas and the heatmap's ramps do sums with them.
- `tests/chartPalette.test.ts` works each out on every theme's page, card and sheet: words 4.5:1, the graph's marks 3:1, a project's hue 3:1 at night. **By day the hues are pale** (the lowest is 1.16:1, on Moon), so a project's name must always stand beside its colour; the check only keeps them from getting paler.
- `ChartBlock` in the kit has its own look, from the theme's names and the tones; a tab passes `color` or nothing.
- The canvas boards, the moon scene, tag colours and the picker's dots are pictures or choices, not chrome: they stay as they are.
