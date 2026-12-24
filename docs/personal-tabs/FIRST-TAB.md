# From a sentence to a first tab

This page alone takes you from what a person said to a tab they can use, when what they want is **a list of things with dates**: each thing has its own page, a photo, notes, and a chart of how often or how much. Plants and watering, bikes and services, clients and meetings, instruments and practice.

Something else? Open one page, then come back here for the steps, which are the same:

| They want | Open |
|---|---|
| things with nothing gathering around them (books, recipes), one number a day, data from the web, files brought in, a board, a calendar | [STARTERS.md](STARTERS.md): which other starter to copy |
| things of several kinds that point at each other, or data they already keep in the vault | [DATA.md](DATA.md), "Pick the shape" |
| a piece the starter does not have | [KIT.md](KIT.md): find it by what you need, open the one page it names |
| a page laid out differently from the starter's | [DESIGN.md](DESIGN.md) |

The person may know nothing of code. Talk in plain words; never ask about layout, files or git. Ask at most three questions, only for what you cannot guess. Then say in two or three sentences what you will build, and start.

## 1. A place for the code

```bash
ls frontend/src/personal_extension/my-tabs/CLAUDE.md
```

If it is there, read it for the person's own rules and go on. If not, the tabs need a git repository of their own. Ask: "I need a private repository on your GitHub to keep your tabs in. Shall I create one?" After a yes, or with the address they give:

```bash
gh repo create thinking-space-tabs --private --clone && mv thinking-space-tabs frontend/src/personal_extension/my-tabs   # or: git clone ADDRESS frontend/src/personal_extension/my-tabs
(cd frontend && npm run tabs:init)      # its rules and docs; never writes over a file
```

No GitHub: `git init frontend/src/personal_extension/my-tabs` keeps it on this computer, and `tabs:init` as above. (A folder `thinkingspace-personal/` beside it means the app owner's computer: their tabs go in its `tabs/`, wherever this page says `my-tabs/`.)

**From here on, change nothing outside `my-tabs/`.**

## 2. Copy the starter under its new name

Set the first line to the person's own words, one thing and several. `ID` is lowercase words joined by dashes. In bash or zsh:

```bash
export ID=bikes ONE=bike MANY=bikes Cone=Bike Cmany=Bikes
cd frontend/src/personal_extension
cp -R reference-tabs/starter-plants my-tabs/$ID && cd my-tabs/$ID
perl -pi -e 's/starter-plants/$ENV{ID}/g; s/Plants/$ENV{Cmany}/g; s/plants/$ENV{MANY}/g; s/Plant/$ENV{Cone}/g; s/plant/$ENV{ONE}/g' *.tsx *.ts
for f in *lant*; do mv "$f" "$(echo "$f" | sed "s/Plants/$Cmany/; s/plants/$MANY/; s/Plant/$Cone/")"; done
```

It compiles as it is. Read each file when you come to it in the table below: they are short, and the comments say why. Then rename its other words the same way: `watering`, `watered`, `water`, `care`, `room`, small and capital (`\broom`, or "bathroom" changes too).

## 3. Make it theirs

| File | Change |
|---|---|
| `tab.tsx` | `icon` (any of `lucide-react`), `description`; delete the `order` line |
| `…sBlock.ts`, what is kept | the `fields` of a thing; what is logged. **The log's name (`watering`), the journal's (`care`) and the field names become file names and words in the person's vault: choose them now, they cannot be renamed later.** Lowercase, digits, underscores |
| `…sTabOrch.tsx`, the frame | what the sidebar groups by (`room`); the words |
| `TodayPageBlock.tsx`, the first view | the question it answers, the button on each row |
| `…PageBlock.tsx`, one thing | the words, the facts in `SummaryPanelBlock` |
| `HowOftenChartBlock.tsx` | what is drawn |
| `…DialogBlock.tsx`, add and change | a field for each of `fields` |
| `PhotoDialogBlock.tsx`, `…MarkBlock.tsx` | nothing |
| `ToWaterWidgetBlock.tsx`, a card for Home | rename it, or delete it and the `widgets` line |

- **Not wanted?** Delete it: the file, its import, its line.
- **Nothing is ever "due"?** Take out `every_days` and `next…Day`; the first view then lists the things, the longest ago first.
- **A number with each date** (minutes, a price, km)? Add a column to the log, `minutes: tabField.number()`. The row's button then opens a `DialogBlock` with a `NumberFieldBlock`, as the add dialog does, and `append({ day, minutes })` saves it. Draw that number in the chart, and add it to the table on the thing's page.
- **More than one entry a day?** Take out `key: 'day'`.

What is left of the starter's words:

```bash
grep -nriE "water|garden|thirst|fern|bathroom|repot|brown|starter|reference" .
```

The rules (`tabs:check` finds most breaches): everything on screen comes from `@/kit/…`, with no colours, borders or boxes of your own; data goes through the data hooks, never browser storage; days and numbers are written by the kit's formatters.

## 4. Check, then look

From `frontend/`, after every round of changes:

```bash
npm run tabs:check && npm run typecheck:src
```

Do what each `do:` line says. Then see it, in a hidden Chrome on a made-up vault, never the person's. Write five or more things with real names into `/tmp/things.json`, in the files the tab itself writes. The clock there always says 18 December 2026. A photo: `"…/photos/a.jpg": { "base64": "…" }`, and `photo: a.jpg` in the note. With the starter's own names, one thing is:

```json
{
  "personal-tabs/bikes/bikes/red-tourer/red-tourer.md": "---\ntitle: Red tourer\nroom: Shed\nevery_days: 90\n---\n",
  "personal-tabs/bikes/bikes/red-tourer/watering.csv": "id,day,note\na,2026-06-02,\nb,2026-09-10,\nc,2026-12-01,new chain\n",
  "personal-tabs/bikes/bikes/red-tourer/care.md": "### 2026-12-01\nThe back wheel still ticks.\n"
}
```

```bash
npm run look -- tab/bikes --out /tmp/look/empty
npm run look -- tab/bikes@Today "tab/bikes@Today@Red tourer" "tab/bikes@Today@Red tourer@Add photo@drop:$PWD/../docs/screenshots/note.jpg" --add-files /tmp/things.json --height 1400 --out /tmp/look/light
```

The same walks once with `--dark --out /tmp/look/dark` and once with `--phone --out /tmp/look/phone`, then `npm run look -- sheet /tmp/look` puts them all on one picture: look at that, and open one large only where something looks wrong. (Looking costs the person's plan by the size of a picture.) After `@` stands what to click, by its words; `type:words` types into the field clicked before, `see:words` waits for them; press the everyday button this way too. Begin each walk with the first view: a tab opens where it was left. One `look` at a time, or give each `--url` to a server you started (`npx vite --port 5199`).

## 5. What must be true

- [ ] The first view answers their question without scrolling or clicking, and what they do every day is one click on it.
- [ ] Empty, it says what will be here and has one button to add the first.
- [ ] Each thing opens its own page, from its row and from the sidebar. Its photo, dates, chart and notes are there.
- [ ] Something missing is said in words ("Never serviced"), and nothing raw shows: no `2026-12-10`, `null` or `undefined`.
- [ ] At most one filled button on a page. Buttons are a verb and its object. Sentence case.
- [ ] Every word is the person's, none is the starter's.
- [ ] The everyday button does what it says on the page at once, and can be taken back.
- [ ] Dark and phone: everything is readable, nothing overlaps.

Fix, and look again only at what you changed.

## 6. Hand it over

Start the app for them: `./build.sh dev` in the app's folder, then http://localhost:5173 in Chrome or Edge, where they first choose the folder their notes are in. Tell them what it does, where to click, that their data is plain files in `personal-tabs/<id>/` in their vault, and what you could not make right.

Then, in `my-tabs/`: a line for the tab in `README.md`; what it keeps and why in `docs/reference/<id>.md`, with its row in that folder's `README.md`; what the two of you decided, dated, in `docs/history/README.md`. Save it there, never in the app's repository:

```bash
cd frontend/src/personal_extension/my-tabs && git add -A && git commit -m "Bikes: a tab for when each was serviced" && git push
```

In their installed app: `./scripts/checkpoint-ship.sh`, once they ask for it.
