# UIKit: loading, empty, failed and done

What a page says when it has nothing to show, is still loading, or something broke, and when something is done.

Everything here comes from UIKit (Thinking Space's own, not Apple's): `import { … } from '@/kit/UIKit'`. Every other piece: [the map](../KIT.md).

| Piece | What it does |
|---|---|
| `DataStateBlock` | Around anything a data hook feeds. Give it `status`, `error`, `onRetry`, `unreadable`, `isEmpty`, `empty`; its children show only when there is something. `loadingLabel` says what is being read. Its `status` is a `TabLoadStatusBlock`. |
| `EmptyStateBlock` | There is nothing yet. Title says what would be here ("No books yet"), description says what to do, `action` is the one way to add. At full size it shows Clawd thinking of your `icon`; `done` when it is empty because all is dealt with, and his flag is up. `compact` inside a panel or column, without the picture; `fill` when a whole pane is empty (centred in it, no dashed box). `picture` takes the icon's place where being done is worth one: a `MoonStillBlock`, Home's moon standing still. |
| `LoadingStateBlock` | You show loading yourself (rare; `DataStateBlock` does it), or as a `<Suspense>` fallback, never `null`: a blank page looks broken. `rows` as many as will come; `shape`: `rows` for a list or table, `text` for a note or an article, `pane` for what has no shape beforehand (a PDF, a picture, a page whose code is coming). `label` says what is being done ("Reading your books") and is shown once the wait is worth a word. `bare` inside a panel that is already there. |
| `ErrorStateBlock` | You show a failure yourself. What failed, why, `onRetry`. `compact` inside a panel; `fill` when a whole pane failed. |
| `StateLineBlock` | The same in one line, where a whole state would shout (a folder in a tree, a menu, a card, the end of a list): `kind` is `waiting`, `empty`, `failed` (with `action` to try again) or `done`. All four take the same room. `inline` inside a line or a cell. |
| `SpinnerBlock` | The turning mark by itself: in a busy button, or a refresh button's own icon (`icon`, `turning`). Never for a page or a panel, and never without words nearby. |
| `UnreadableFilesBlock` | You show unreadable files yourself (takes `TabUnreadableFileBlock[]`, a type of DataKit's: what `unreadable` of the data hooks holds). Never hide them: the person's data is in them. |
| `BannerBlock` | A message that stays until its cause is gone. `tone` is a `BannerToneBlock`: `info`, `good`, `warn`, `bad`. |
| `ProgressBarBlock` | How far along something is, 0 to 1, with `detail` in words ("3 of 12"); `null` until the share is known. It has the accent the person chose; `tone` `good` when done, `bad` when it stopped, and `detail` says so. `thin` along the edge of a line that has the words. A share that is a figure and not a wait is a chart. |
| `showTabNoticeBlock` | A message that passes: `showTabNoticeBlock({ text, tone, action })`. An `action` (Undo) keeps it up longer. |
| `showTabErrorNoticeBlock` | The same for a caught error: `showTabErrorNoticeBlock('Could not save', error)`. |
| `openTabUndoBlock` | Holds back for eight seconds what cannot be taken back once it is sent, with Undo in a message: `const { goesOn, letGo } = openTabUndoBlock('Sent'); if (await goesOn) await send()` (a `TabUndoBlock`). Call `letGo()` when your page goes away: leaving is not undoing. Closing the app ends the moment too and it goes on, but what is sent while the app closes may not arrive: **keep the words the person typed (`useTabDraftBlock`) until `send` itself has worked.** Not for the tab's own records: the data hooks undo by themselves. |
| `useTabTaskBlock` | Wraps anything slow a button starts: `{ run, busy, doing, result, error, reset }` (a `UseTabTaskBlock`). Use it for every AI call, web request and anything another program does, and give the button `busy={task.busy}`. Its second argument is a `TabTaskOptionsBlock`: `waitsFor`, a sentence said after ten seconds ("Still waiting for GitHub."), so a long wait does not look stuck; and `on`, for work on one of several things: `on: id => ({ key: id, says: 'Storing…' })`. Then `doing[id]` is what is being done to that thing, two things go on side by side, and the same one is not begun twice. Show it on the thing: `<StateLineBlock kind="waiting" inline>{task.doing[id]}</StateLineBlock>`. |
| `copyTabTextOrch` | Copies text to the clipboard (falls back where the Clipboard API is missing). |

The data hooks already show a notice when a save fails and when something is removed (with Undo). Do not add your own for those.
