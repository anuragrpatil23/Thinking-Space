# iPhone and iPad: a thought in one touch, haptics, keys

**Open when:** touching the dock's +, New Note on iOS, what the app opens with after iOS ended it, haptics, or the iPad's keyboard commands.

- **The dock's + starts a new note and takes the keyboard** (`useNewNoteTabBlock`, `newNoteRequestBlock`). New Note is one page for the whole app, so it keeps one tab: the + brings that tab to the front, or opens it *at* `/new-thought` (`openPlaceInTab`). Opening a tab on Home and going on from there does not work: the tab's own address wins it back. Opening New Note any other way does not raise the keyboard.
- **The app comes back to the note that was open** when iOS ended it, for four hours (`leftPlaceBlock`): one sitting with its interruptions. The place is written when the app is left and removed when it is in front, so after a crash it starts on Home and never on the note that may have caused it.
- **Haptics** are three, by name (`hapticBlock`): `tick`, `delete`, `hold`. Checkboxes and switches have it from one listener, for a finger's click only. Never from a timer, a load or a sync.
- **The iPad's keys and menu bar** come from `electron/src/lego_blocks/appCommands.json`, the Mac menu's list (`AppMenu.swift`). An item presses the page's own key or opens an address; the system's Find and Close are taken out, because they have the same keys.
- **An ordinary start reads only what changed**: the app walks the folder once and compares time and size (the debug console's line `[sync] …: N files compared, N read`). The count of every file seen in `look:ios` is the tool's own doing: it clears the web storage and writes the vault again.
