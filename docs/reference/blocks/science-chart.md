# The chart to work with (`ScienceChartBlock`)

What it is and how to use it: [uikit-results.md](../../personal-tabs/kit/uikit-results.md). This page is why its code is shaped as it is.

- **Two charts on purpose.** `ChartBlock` (Recharts) stays the calm one for how something is going. This one is drawn by hand as SVG: a ruler for an axis, exact figures under the pointer, scales that slide into one another. Neither is to grow into the other.
- **Layers.** Pure numbers in `services/lego_blocks/units/`: `chartScaleBlock` (scale, round amounts, ruler), `chartCurveBlock` (paths, names apart), `chartStatsBlock` (intervals, differences, fit, density), `scienceReadBlock` (what is given to what is drawn). A picture per kind in `components/lego_blocks/units/ui/Science…Block.tsx`, on the axes of `ScienceAxesBlock` and in the card of `ScienceFrameBlock`. `units/ui/ScienceChartDrawnBlock.tsx` holds each kind's choices, its words and its numbers, and is loaded when the first one is shown.
- **Bars are planned before they are drawn** (`scienceBarsReadBlock`): one function says whether they stand or lie, where each is and what it is called, and is tested without a page. How wide words are is worked out from their letters (`chartNamesBlock`), not measured, so that the plan is the same in a test. The pieces' colours are AI activity's hues at its strength, from `chartPaletteBlock`; their order keeps neighbours in a pile apart for colour-blind eyes.
- **The statistics are the textbook ones and are named under the chart**, so that a reader can check them; `tests/scienceChartNumbers.test.ts` holds them to figures worked out elsewhere. Differences are worked out as differences, never read off two intervals that overlap.
- **Smoothing is done run by run, before the mean**, so that the band stays the band of what is drawn, and along a straight line through the neighbours, so that it neither lags nor bends the ends.
- **Three hues and a grey** (`themes/science.css`). Only three hold apart for every kind of colour blindness when any two may cross; each was checked against both cards. A fourth line is the first hue, dashed. A colour change is checked again, all pairs.
- **The curve never swings past a point** (monotone), so that a peak in the picture is one in the data.
- **Points closer than the eye can part are drawn as their mean** (`chartCrowdsBlock`): the crowded end of a log scale is otherwise a scribble, and slow.
- **Nothing runs at rest.** `useSlidingScalesBlock` asks for frames for 380 ms and hands back the same scale afterwards: the lines are memoised on it, so that a pointer move draws the needle and the dots, not the lines (0.4 ms).
- **Everything is a `<text>` or a `<path>` in one `<svg>`** so that copying makes one picture of it (`chartPictureBlock` writes the styles onto it). HTML only for what is not part of the picture: the box under the pointer.
- **A clip has its own id in every chart** (`useId`): two with one id cut each other's lines.
