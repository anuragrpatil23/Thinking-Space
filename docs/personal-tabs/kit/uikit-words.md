# UIKit: numbers and days in words

One way to write a day, a time, a number and an amount, in the person's own region.

Everything here comes from UIKit (Thinking Space's own, not Apple's): `import { … } from '@/kit/UIKit'`. Every other piece: [the map](../KIT.md).

Never show a stored value raw. `2026-12-10` is for the file; the person reads "Dec 10".
These, the calendars, boards and charts write dates and numbers in the region the person chose in
Settings → Appearance → Dates and numbers (India gives "10 Dec" and "12,34,567.5"), the device's own until
they choose. Do not pass a locale of your own; a format the region does not give is the tab's to write.

| Piece | Gives |
|---|---|
| `formatTabDayBlock` | "Dec 10", or "Dec 10, 2025" in another year |
| `formatTabMonthBlock` | The month a day is in: "July 2026"; `formatTabMonthBlock(day, true)` → "Jul" |
| `formatTabDayTimeBlock` | When something was said: "4:01 PM" today, "Yesterday, 4:01 PM", "Dec 17, 4:01 PM", another year with its year. Draw it again when the day changes |
| `formatTabFullTimeBlock` | The same in full, for the tooltip: "Thursday, December 17, 2026 at 4:01 PM" |
| `formatTabTimeBlock` | A clock time as the region writes it: "9:30 PM" or "21:30"; `formatTabTimeBlock(at, true)` → "9:30p", for a chart |
| `formatTabHourBlock` | An hour under a chart: "9p", or "21" where the region counts to 24 |
| `appLocaleBlock` | The region in Settings, for a date no formatter here writes: `date.toLocaleString(appLocaleBlock(), { weekday: 'long', hour: 'numeric' })` |
| `formatTabDayFromNowBlock` | "Today", "Yesterday", "in 3 days", then the day |
| `formatTabDayInSentenceBlock` | the same after other words: "Watered yesterday", "Watered Dec 10" |
| `formatTabTimeAgoBlock` | "just now", "12 min ago", "3 h ago" (for `created` / `updated`) |
| `formatTabDurationBlock` | how long something took, from milliseconds: "45m", "2h 15m" |
| `formatTabNumberBlock` | "1,240.5"; `(value, 1, 1)` keeps one decimal so a column lines up |
| `formatTabMoneyBlock` | "$1,240.50"; `(1050, 'EUR')` → "€1,050.00", `(1050, 'EUR', 0)` → "€1,050". Dollars unless told: which currency is the person's is a setting of the tab |
| `formatTabPercentBlock` | 0.42 → "42%" |
| `formatTabCountBlock` | "1 book", "3 books" |
| `toTabDayBlock` | Today (or a `Date`) as the `YYYY-MM-DD` a `date` field stores |
| `parseTabDayBlock` | A stored day as a local `Date` |
| `shiftTabDayBlock` | The stored day so many days on: `shiftTabDayBlock(day, -30)` |
| `tabDaysBetweenBlock` | Whole days between two stored days: `(from, to)` |
| `tabWeekStartBlock` | The stored day the week of a day begins, in the person's region |
