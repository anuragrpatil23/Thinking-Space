# The pictures on the tab cards (iPhone and iPad)

**Open when:** a tab card shows the wrong page, an old one or only an icon; or you change how tabs change in the native bars.

Code: `ios/App/App/TabPictures.swift` (taking, files, letting go), `TabSwitcherView.swift` (the cards), `RootShellViewController.swift` (when), `useTabPicturesBlock.ts` (the page's half), `tabPlaceBlock` (which icon).

## When one is taken

| What happens | The picture |
|---|---|
| The cards, the search or the drawer are about to come | taken first, while the page is free; it is the one kept if the tab is then left |
| A tap of the shell's own: `+`, a tab in the iPad's pill | taken right after the page was told. The page's next drawing reaches the screen on the same main thread, so it cannot come between |
| The page itself changes the tab (a link in a new tab) | the page says so first (`leavingTab`). It is a race: the shell answers with the time it took it, and one taken after the next tab was drawn is forgotten |
| A dialog, a sheet or the keyboard is over the page | none, and an older one goes |

`afterScreenUpdates` stays **off**. It copies what is on the glass, at once. On, it waits for the page's next drawing, which is the next tab.

Before 2026-12-25 a picture was taken only as the cards came up, of the tab in front: every tab left by `+` or a link stood there as a grey letter, and the picture was cut from the page's middle, without its heading.

## What is kept

- From the page's top (under the clock, on the iPad under the bar), at its full width, 170 points wide: the size of a card. 20 to 90 KB as a file.
- In the app's caches folder, `tab-pictures`, never in the vault. The names are hashes of the tab and of the look, because what the page sends is no part of a path. Unreadable while the device is locked.
- In memory only while the cards are open.
- The file goes with its tab, and all of them when another folder is chosen.
- One picture is of one look (theme, light or dark). In another look the card shows the icon until the tab is visited again.

## Measured (Simulator, 2026-12-25, a busy Mac)

- Taking one, on the main thread: iPhone 2 to 6 ms, iPad 4 to 15 ms (once 20). Nobody waits for it.
- Eight tabs on the iPhone: the app's process 41 MB with the cards closed, 64 MB open, 41 MB closed again. The web page's process did not change (156 MB).
