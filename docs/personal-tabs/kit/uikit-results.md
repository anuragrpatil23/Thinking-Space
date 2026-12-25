# UIKit: the chart

**`ScienceChartBlock` is the chart, for every page.** Exact amounts under the pointer, a ruler for an axis, words that never lie on one another, colours that hold apart, the numbers as a table, copying. The plain `ChartBlock` ([tables, lists, days and charts](uikit-tables.md#numbers-and-charts)) is only for small things of the interface: on Home, in a card, beside a number. In doubt, take this one.

| Piece | Use it when | Not for |
|---|---|---|
| `ScienceChartBlock` | Any chart a person reads: a number over days, amounts for a few things or hundreds, by month, a price, results with an interval, several runs or a baseline. One piece, eight kinds (below). It stands on a card of its own, with its title, what its marks mean in words, its numbers as a table and copying; `bare` leaves the card out. | A small trend on Home, in a card or beside a number: `SparklineBlock`, `ChartBlock`. |
| `createScienceTogetherBlock` | Several charts should point at one place and show one stretch: see "Several charts read together" below. *Not yet proven: no tab here uses it.* | Charts whose bottom axes measure different things |

## Pick the kind by the question

| The question is… | `kind` | Give it |
|---|---|---|
| how did it go, day by day, and what happened when? | `time` | `y`, `lines` (`ScienceTimeLineBlock[]`: `key, name, points` of `at` in milliseconds and `value`), and what else belongs to the days (below) |
| how does it change along something (steps, dose, size)? | `lines` | `x`, `y` (`ScienceAxisBlock`), `lines` (`ScienceLineBlock[]`: `name`, `points`, `isBaseline`) |
| how much is it for each of these, few or hundreds, or by month? | `bars` | `measure`, `series` (`ScienceBarSeriesBlock[]`: `key, name`), `rows` (`ScienceBarRowBlock[]`: `key, name, values`, one value for each series), `layout`: `stack`, `side` or `share` |
| which of these is better, and can one tell? | `compare` | `measure`, `rows` (`ScienceRowBlock[]`: `key, name`, an amount, `group`, `isBaseline`) |
| what is each number made of, and what was left out? | `parts` | `measure`, `parts` (`SciencePartBlock[]`: `key, name, group`), `wholes` (`ScienceWholeBlock[]`: `key, name, whole, parts`), `rest` |
| does one amount go with another? | `relation` | `x`, `y`, `dots` (`ScienceDotBlock[]`: `key, name, x, y, group`) |
| how are the values spread? | `spread` | `measure`, `groups` (`name`, `values`) |
| does it hold on every task, place or person? | `many` | `x`, `y`, `charts` (`name`, `lines`): small, on one scale; a press opens one large |

```tsx
<ScienceChartBlock
  kind="lines"
  title="Wide learns the most"                       // what one learns from it, not "Loss over steps"
  subtitle="Validation loss of three ways to train"
  x={{ name: 'Training steps' }}
  y={{ name: 'Validation loss', unit: 'nats per token' }}
  runWord="seeds"
  lines={[
    { name: 'Baseline', isBaseline: true, points: [{ x: 200, runs: [2.9, 3.1, 3.0] }, …] },
    { name: 'Wide', points: [{ x: 200, runs: [2.8, 3.0, 2.9] }, …] },
  ]}
/>
```

## Give it what was measured

**The runs, not their mean.** An amount is one of these; the chart works out the rest and says under it which way it did:

| You have | Write | It draws |
|---|---|---|
| several runs of the same thing | `runs: [0.71, 0.74, 0.70]`, in the same order everywhere | the mean, its 95% interval (Student's t), every run |
| a share of a count | `value: 41, of: 60` | the share and its 95% interval (Wilson) |
| a figure and its 95% interval | `value`, `low`, `high` | the same |
| one figure | `value` | the figure, with nothing said about how sure it is |
| nothing | `value: null`, on a row `none: 'not run'` | the words |

**A baseline** (`isBaseline`) is grey, and everything is compared with it: a row is in colour only when the 95% interval of its difference leaves out zero. Rows with a `group` are compared within it. When the runs of two rows belong together (the same seeds, the same people), say `isPaired`: differences are then taken run by run, which finds smaller ones. The differences are not corrected for how many there are; the note under the chart says how many.

## Bars for few or for hundreds

`ScienceBarsBlock` is what it takes. Give the rows in the order they are to stand, largest first unless they have an order of their own. The chart decides the rest: bars stand while every name fits level under its own, and lie down when one does not, one line each, growing downwards; a name that is still too long loses its middle, never so that two look alike. On a phone the name stands over its bar. Colours too thin beside each other become a small chart each.

- **Months** (`isTime`) always stand; names are left out where there is no room.
- **Too many**: give the first ones and one last row with `isRest` ("275 others") that `onPick` opens. It runs off the end when it is longer than the scale, so that it presses nothing flat. The shared table's chart does all this by itself.
- **Quiet words** after a name (`more`: "3 packets"), rows under one heading (`group`), a total that is not the sum (`total`, for averages, or two things in one hour): the box says it, and nothing stands over the bar, whose height is another amount.
- **Whole things** (`measure.isWhole`): no half a packet on the axis.
- **Colours** come by themselves, seven of them; `isQuiet` is the grey of the rest. For a colour with a meaning: `color: chartSurfaceBlock(CHART_HUES_BLOCK.emerald)`: one meaning, one colour, in every chart of a page.
- **Your own words** under the pointer: `tip`. Another place that lights a colour up: `lit`.

- **Not in yet** (`isExpected`): hatched. **Held against an amount**: `mark` on a row (`value`, `words`), a short upright line, and `marks` says once over the first what they are.
- **Bars that stand, over days**: `picked` is the key of the row picked on the page (a soft band), `guides` are upright lines through a row (a day of rest), `spans` put rows together (a week: `from`, `to`, `label`, every other one `isShaded`). A series with `isHatched` is striped: the part of the one below it that is of another kind.
- **In your words**: `said` in place of the amount ("≥ 40"), `note` quietly at the far end of a bar that lies. `isLying` lays them down also where they could stand.
- **Several small ones in a row** (`isSmall`, with `tall` some 90): round amounts only, no ruler and no axis name; the page says once what is counted. With `legend={false}` where the page names the colours itself.

## Over days

`ScienceTimeBlock` is what it takes. Every value given is drawn, straight from one day to the next, nothing smoothed; `null` breaks the line (`joinsGaps` does not).

| To show… | Give |
|---|---|
| a path, one that is only expected, a level that jumps, a few days something was known | a line's `look`: `line`, `dashed` or `dotted`, `steps`, `points`; `mark` for a dot, square or diamond at each; `hasFill` fades its colour out under it; `area` fills it whole (parts on one another: added up beforehand, the largest first) |
| amounts that hold for a stretch: a year, and its quarters on one another | `pieces` (`ScienceTimePieceBlock`: `from, to, low, high, color`), `look: 'expected'` hatched, `title` over it, `label` in it |
| a range to stay in or watch | `bands` (`ScienceTimeBandBlock`: `low, high`, and `from, to` for a stretch), `isOpen` while it still forms. As faint as it can be: the line is what counts |
| amounts named at the right edge | `edge` (`ScienceTimeEdgeBlock`: `value, label, note`), `isBadge` for the one now |
| what happened when | `strip`: marks in a row under the days (`ScienceTimeStripItemBlock`: `at, mark, name`), with an arrow by `trend` |
| one day, one value | `today`, `dots` (with `low` and `high` also how far it goes) |

**Along an amount** in place of days: give `x`, and every `at` is that amount (what a thing is worth at each price). A line's `against` holds it against a level, faint in one colour over it and in another under it; a dot's `label` names it, clear of the lines.

**Several charts read together**: give them the same `together` (`createScienceTogetherBlock()`, kept in a `useState`, a `ScienceTogetherBlock`). Pointing at a place in one shows it in all, and a stretch zoomed into is the stretch of all; `together.subscribe` and `read` tell the page which place that is. `band` on a line fills from the lowest to the highest of several round it; `isBehind` keeps it faint and unread (a line before it was smoothed); `readsNearest` reads the nearest point where lines were not measured at the same places.

**Turn it into a table of your own**: with `bare="titled"`, `turn` (`ScienceTurnBlock`: `table`, `isTable`, `onTurn`) puts the same two icons at the right of its title as over the shared table. It keeps its height. For a table that says the same in more rows, in place of one under the chart; keep `isTable` with `useTabChoiceBlock` and it is remembered.

The words along the days and at the edge find their own places and leave out what has no room; on a phone the edge's words stand inside. Under the pointer both axes answer with the nearest day and the exact amount of the nearest line (`say`, where the axis rounds). Several lines have a box with all of them; one line needs none. `tip` puts your own words in it: only what the axes do not say, and null on a day with nothing to add. The box finds the place where it covers least. A drag says how much each line changed over the stretch and zooms into it; ⌘ with the wheel or a pinch zooms too; a double-click goes back. Another range or measure slides over. A press on the amounts makes them a log scale where that tells something. None of it has to be asked for. `from` and `to` choose the stretch, `tall` the height, `onPick` opens a day, `lit` lights one line up.

A line's colour with a meaning: `chartLineBlock(CHART_HUES_BLOCK.orange)`; a surface's: `chartSurfaceBlock(…)`. One meaning, one colour, on the whole page. A dot or a name of your own in a chart's colour: `chartColorBlock(color, isDark)`, with `const { hostRef, isDark } = useDarkModeClassBlock()` and `hostRef` on an element around it.

Under the pointer the axis says the bar's amount; the box comes only where there is more to say. The bars grow once, as the chart opens, and slide when the page's choice changes: keep each row's `key`.

## Parts of a whole

Each upright bar is a whole, in grey, and its parts stand inside it: a share is seen with what it is a share of. Any whole that falls into parts: answers right, wrong and not given; tasks by how they ended.

- **Parts** go from the bottom up. Those with the same `group` are one colour, the strong shade first: what the group is about ("says so"), then the other ("does not"). At most three colours. `isQuiet` is grey; `isLeftOut` is striped and stands at the top.
- **The grey left over** is what no part has: say what it is with `rest`.
- **Under each bar** stands the share of the strong part in its group, and fainter where it is of fewer than 20. For other shares: `shares` (`ScienceShareBlock`: `name`, `part`, `of` which parts; left out, of the whole).
- **`group`** on a bar puts it with others under one heading; **`panel`** is the same bars in another setting, in a row under the first on the same scale. `isBaseline` stands a little apart.

Where the wholes differ in size a person can turn them all to one height ("Share"). Too many bars for the width go on to a next line.

## When it must do more

| To… | Use |
|---|---|
| start on a log scale | `log: true` on the axis. A person changes it by pressing the axis, where every amount is above zero |
| put bars on a log scale | `log="auto"` on `bars`: there only where the largest would press the rest flat; `true` starts with it. It stands on zero, and a press on the axis changes it |
| fix the ends, as for a share | `range: [0, 1]` on the axis |
| write amounts your way | `format` on the axis |
| name a few set places along the bottom ("none", "1 to 4") | `places` on `x`, each with `under` for a quiet second line; `afterBreak` where one does not follow from the last |
| pick out the row the page is about | `isPicked` on it |
| draw it under a title of the page's own, without a card | `bare` |
| let the person choose the range or the measure | `choices`: a row of its own under the title, never beside it |
| stand on a page's own card with the title over it | `bare="titled"`: `title` in the middle, `subtitle` under it, then a row with your switches (`choices`), `note` at the foot; at the right of the row its table, what it is drawn on and Copy. A long choice takes `SCIENCE_CHOICE_UNDER_CLASS_BLOCK`: on a phone, under the row. `bare="tabbed"` where the card's tab is the title. `y.isInTitle` where the title names what is measured |
| give a picture of your own the same head and foot | `ScienceHeadBlock`, `ScienceFootBlock` (`caption`: a sentence on the whole figure; `notes`: footnotes, each on one mark or word, with * where one is meant) |
| draw a level to be held against, such as before training | `levels` |
| show a point that does not belong to the line | `apart: 'on fewer examples'` on it: a ring, not joined |
| say more about a point when it is pointed at | `said: '41 of 60'` |
| open the run, the row or the dot | `onPick` |
| add a caveat | `note`, after what the chart says itself |

The pieces' types are `ScienceChartPropsBlock` and the ones named above.

## What it does unasked, do not build again

Both axes read exactly under the pointer; arrow keys read it too. A drag over lines gives the change of each and zooms; a pinch zooms; a drag over dots takes them out and fits them alone. A press on a name puts the others back. Smoothing, every run, the difference from the baseline, the numbers as a table, copying the picture (sharp on a slide) and the numbers, and what it is drawn on (plain, graph paper, night) are on its two tabs. On the iPhone the names stand under it.

Keep it to three lines beside the baseline, or use `many`: a fourth takes the first colour again, dashed.

See it working: the gallery's Results view ([STARTERS.md](../STARTERS.md)).
