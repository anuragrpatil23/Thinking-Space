# Designing a tab

The person asking for a tab should not need to know what a sidebar group or an empty state is. Noticing those things is the agent's job. This file is how to do it without taste: a few questions, a few tables, and a checklist to run against a screenshot.

A personal tab is a **workspace**, with its own icon in the side rail, its own sidebar (the views, then the things it is about), and beside it a page with a title, the content, and the answer in a few numbers. Open a starter tab before designing ([STARTERS.md](STARTERS.md)); that is the standard.

Work in this order. Do not write code before step 6.

## The test for every decision

From the pages the app owner's own workspaces settled on:

1. **What, why and what came of it are readable on the surface**, without a click and without knowing the person's shorthand. If a reader cannot tell what they are looking at, the page has failed, however complete the data.
2. **Details are one step away, and the step goes down, not sideways**: all books → one book → its notes. A number with no way to what is behind it is a dead end.
3. **One way to show each thing.** One table for books, one page for a book. Two renderings of the same thing read as two different things.
4. **Nothing is hidden, and nothing is dumped.** Everything is shown, in the place where it belongs. Ask of anything new: where does this live? Put it there, and nowhere else.
5. **A gap in the data shows as a gap**, in words ("Never watered", "No notes written yet"), never as an empty box or a guess.
6. **Nothing about one person's data is in the code.** The tab reads fields and files; the words and numbers come from the vault.

## 1. Write down the things and the verbs

From the request and any reference (a screenshot, an artifact, another app), list:

- **The things.** The nouns the tab is about. "Books." "Plants." Usually one, sometimes two.
- **What each thing has.** Its fields, and anything that gathers around it over time (a watering every few days, a journal).
- **The verbs.** What the person does: add, tick off, move to another stage, log today's number, look one up.
- **The everyday verb.** The one thing they will do most. This decides the first view.
- **The questions.** What the person wants to know at a glance: "what needs water today", "how many did I read this year". These become the summary column and the views.

If you cannot fill these in, ask. At most three questions, in plain words, each with an example answer:

> What do you want to keep for each book? (for example: author, whether you finished it, a rating)

Do not ask about layout, colours or components. Those are yours to decide.

## 2. Lay out the sidebar

The sidebar answers "where am I and where can I go" for the whole tab.

| It has | Rule |
|---|---|
| **Views**, first | One per question about *all* the things ("Library", "Today", "Overview"). One to four. Each has an icon and a one-word name. The first is the one opened most. |
| **The things**, below, in folding groups | Group by the field that says where a thing stands (status, room, category). Each group shows its count. A heading above the groups carries one figure ("6/11 read"). |
| A **mark** on a thing | `InitialMarkBlock` (its first letter), and at the row's end only the one detail worth a glance (a dot when it is due). Nothing else. |

A tab about one stream of numbers (a daily log) has views and no things. A tab with a single page has no sidebar: pass no `sections`.

Selecting a view shows that view's page. Selecting a thing shows **that thing's own page**. Keep which is selected in `useTabPlaceBlock`: it survives leaving and coming back, and the top bar's Back steps through it.

## 3. Lay out each page

Every page is a `TabPageBlock`: a title, one line under it, and then, top to bottom, an answer.

| Part | What goes there |
|---|---|
| `title` | The view's name, or the thing's name. |
| `description` | What the page is for, in one plain line ("Every book, and where each one stands."). For a thing, its most identifying detail (the author, the room). |
| `meta` | One small fact on the right: how many, how fresh ("11 books", "Watered 2 days ago"). |
| `actions` | Everything the page can do. The everyday verb is the one `primary`. |
| `aside` | The page's answer in a few numbers: one or two `SummaryPanelBlock`s. On a thing's page, the facts about it. |
| the content | Most important first. Pick from the table below. |

How the things are shown, on a view's page. Take the first row that fits:

| If the things… | Show them as | Kit piece |
|---|---|---|
| grew out of one another, and how they connect is the question | a linked board on a canvas | `LinkedBoardBlock` in a `BoardPageBlock` |
| move through a few stages, and moving them is the everyday verb | a board of columns | `BoardBlock` |
| are about a date in the future (due, booked, planned) | a calendar | `CalendarMonthBlock` |
| are numbers recorded over time | a chart, with the entries as a table in another view | `ChartBlock`, `DataTableBlock` |
| are compared by several fields | a table, grouped by where they stand | `DataTableBlock` with `groups` |
| are recognised by sight, or browsed | cards | `CardGridBlock` |
| are things that happened, read in order | a timeline | `TimelineBlock` |
| have a name and one or two details | a list | `ListGroupBlock` |

Above it, when things have dates worth seeing at a glance: a `MonthStripBlock` ("When you finished them"). It shows when things happened and, as plainly, when they did not.

When two rows fit, make them two **views in the sidebar** (Library and Stages), the everyday one first.

## 4. Decide how things are opened and changed

| Situation | Do this |
|---|---|
| Look at one thing | Its own page: selecting it in the sidebar, clicking its row, its card or its mark all go there. |
| See how a thing on a canvas board connects, and keep clicking around | The inspector: `InspectorPanelBlock` in the frame's `inspector`, beside the board. It says what the thing is, what it came from and what it led to, with one button to read it. |
| Read one thing at length without leaving the page | `RecordPanelBlock`, opened from the inspector or a row. |
| Add a new thing, or edit one, with more than three fields | `SidePanelBlock` with a form. One panel for both. After adding, go to the new thing's page. |
| Add a new thing with up to three fields | `DialogBlock`. |
| Make an entry many times a week (today's number, a journal line) | A form on the page itself. Not behind a button. |
| Flip one yes/no, or change where a thing stands | In place: a `CheckboxBlock`, a `WorkspaceSegmentedBlock`, a board move. Saved at once, no Save button. |
| A setting for the whole tab | `DialogBlock` from a page action. |
| Take something out | Records: remove (the kit offers Undo). Things that own files: set aside. Never "are you sure?" for one item. |
| Something that truly cannot be undone | `ConfirmDialogBlock`. |

## 5. Place the actions

List every action first, then place each by this table.

| The action… | Goes |
|---|---|
| is the everyday verb | the one `primary` page action (or the on-page form) |
| applies to the whole page (export, set a goal) | page `actions`, not primary |
| applies to one row | that row's `rowActions` menu, and the thing's own page `actions` |
| removes or sets aside | marked `destructive`; the kit puts it in the menu |
| is a filter or a search | the page `toolbar`, and only once there are enough things to need it (more than about six) |

Hand the whole list to `actions`. The kit decides what shows as a button and what goes in the menu. Never lay out a row of buttons by hand.

## 6. Say what the page says

- **Names**: the person's word for the thing. "Library", not "Book Manager".
- **Empty state**: what will be here, and the one way to add the first. "No books yet", never "No data".
- **Buttons**: a verb and its object. "Add book", "Water it", "Set aside". Never "OK", "Submit", "Yes".
- **Errors**: what happened and what to do, in words the person would use. No codes.
- **Stored words vs shown words**: files hold `to-read`; the page shows "To read".
- **Numbers and days**: always through a formatter. "Dec 10", "in 3 days", "1,240", "72.0 kg".
- Sentence case everywhere. No exclamation marks. No emoji unless the person used them.

## 7. Build it

Copy the nearest starter ([STARTERS.md](STARTERS.md)), rename, then change it. Every piece comes from [KIT.md](KIT.md).

- One `TabWorkspaceBlock`, in the `…TabOrch.tsx` file, which holds the data hook, what is selected, and any add/edit panel. Nothing else.
- Each view and the thing's page is its own `…PageBlock.tsx`, each one `TabPageBlock`.
- Wrap whatever shows loaded data in `DataStateBlock`: loading, empty, failed and unreadable files in one go.
- No backgrounds, borders, shadows or colours of your own. Anything that needs a surface goes on a `WorkspacePanelBlock`. `npm run tabs:check` fails on hand-built panels.

## 8. Look at it

Run the dev server, open the tab from the side rail, take a screenshot, and go down this list. Fix and look again, up to three rounds. If something still fails after three, say which and why.

With no data:

- [ ] The tab has its own icon in the rail, and its name in the top bar.
- [ ] The first view explains itself: title, a line of description, an empty state with one button.
- [ ] That button and the page's primary action do the same thing.

Add five or more realistic things (real names, varied dates; not "test 1"), then:

- [ ] The sidebar lists the views, then the things in groups with counts. Selecting a thing opens its page and highlights it.
- [ ] The first view answers its question without scrolling: the summary column says it in numbers.
- [ ] The everyday verb is reachable in one click or none.
- [ ] No page has more than one filled (primary) button, and it is the everyday verb. A page where each row has that verb has none. On an empty page "Add …" is filled twice, above and in the middle: it is one action.
- [ ] Nothing shows a raw stored value: no `2026-12-10`, no `to-read`, no `null`, no `undefined`.
- [ ] Numbers in a column line up on the right with the same decimals.
- [ ] Every row, card and mark that looks clickable is, and goes to the same page for the same thing.
- [ ] Something missing is said in words, not left blank.
- [ ] Removing or setting aside shows a notice with Undo, and Undo brings it back.
- [ ] If there is a canvas board: it moves and zooms, the small map shows where you are, a box's title selects it, and the inspector opens beside the board without covering it.
- [ ] Selected things are the raised surface the kit gives them; the only solid block of colour is the primary button.
- [ ] Put it beside a starter: same sidebar, same title size, same panels, same margins. If it differs, something was built by hand.

Then the edges:

- [ ] A long name (60 characters) does not break the sidebar or the title.
- [ ] Fold the sidebar with the top bar's button: the page takes the width and nothing overlaps.
- [ ] Narrow the window (about 900 px): the summary column moves above the content; tables keep their main columns.
- [ ] Switch the app to dark mode: nothing is unreadable, no white boxes.
- [ ] If a reference was given: the things, their fields and the everyday verb match it. Its look is not supposed to match.

## 9. Things that are always wrong

- A page of form fields as the tab's first screen. The first screen is an answer.
- A form in the inspector, or a board squeezed into a page with other content (a board is the whole page).
- Box positions saved to a file. A board is laid out from its links, so it never goes stale.
- "Are you sure?" before removing one item (it has Undo).
- A Save button on a single switch or segmented control.
- A dropdown for two or three choices that fit on screen.
- A table for things with one field, or a list for things with six.
- Numbers nobody asked for. Every row in a summary answers a question the person has.
- A chart with two different units on two axes.
- View switches both in the sidebar and on the page for the same thing.
- A box added to hold a fact that has no home. Find its home, or fix the data.
- Placeholder text doing a label's job.
- A fixed grey, a pixel font size or a hand-tuned shadow (`text-zinc-500`, `text-[11px]`, `shadow-[…]`). Use the named styles in [contracts/UI-STYLES.md](../contracts/UI-STYLES.md), so the tab matches the app and follows its theme.
