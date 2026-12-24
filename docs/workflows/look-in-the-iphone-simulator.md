# Use the real iPhone or iPad app in the Simulator

**Only when the person asks for it.** It is no part of a ship, of `npm run check` or of any other guide's steps: it takes minutes and starts a whole device on their Mac. A change to a page on the phone is looked at with `npm run look -- --phone` or `--pad` ([see-it-on-screen.md](see-it-on-screen.md)).

**Use when:** they asked, and it shows only in the real app: the native bars and drawer, the clock's strip, the on-screen keyboard, gestures, turning the device.

```bash
cd frontend
npm run look:ios -- --build "settings@Appearance@edge"          # build, then an iPhone on iOS 27
npm run look:ios -- --ipad --dark --sheet "thinking-space?file=Every%20shape.md@Full screen@scroll:down"
```

It builds the app without signing, starts the Simulator with no window, gives it the made-up vault of `npm run look` (and a made-up book), and drives it from outside as a finger does. Never the real vault, never iCloud, never the person's device. The Simulator is off again afterwards; `--keep` leaves it on for the next run. One at a time on a Mac: it refuses to start beside another. `--contrast` and `--solid` turn on "Increase contrast" and "Reduce transparency"; `--keys` is a real keyboard connected, none on the screen; a step `names` writes the whole screen as VoiceOver reads it, the bars too, to `names-N.txt`. All options stand at the top of `frontend/scripts/look-ios/look-ios.mjs`.

It says **only what is wrong**, a line for each. Open a picture when a line, or a sheet (`--sheet`, eight small pictures on one), shows something odd; not all of them.

| It says | It means |
|---|---|
| the strip behind the clock is N lighter or darker | iOS's own fade has another colour than the page |
| "Title" stands at N, under the clock | the page is too high though nothing is scrolled |
| "Title" moved by itself | the page shifted with no finger on it |
| the page keeps A clear of the clock, the system says B | a safe area went stale |
| the whole window is moved; wider than the screen; pushed sideways | what must stand still was scrolled |
| pastEdge, underKeyboard | words cut off, a field behind the keyboard |
| small, tinyText, faint (only with `--all`) | the audit of `npm run look -- --audit`, for what is on the screen |

## Steps

A page is a route, then steps, each after an `@`. A picture is kept after each.

| Step | What the finger does |
|---|---|
| `Label` | taps what reads Label |
| `tap:x,y` `hold:Label` `double:Label` | in points, or as a share of the screen (`tap:0.5,0.3`) |
| `scroll:down` `flick:down` | slow and lifted at rest; quick and let go. Also up, left, right, and how far: `scroll:down 0.3` |
| `drag:x,y>x,y` `pinch:0.5` `edge` | from one place to the other; `drag:x,y>x,y,3000` is let go while it moves, at that many points a second; `edge` is the swipe from the left side |
| `type:words` `Dismiss keyboard` | types; the second is the blue tick |
| `key:cmd+k` | presses it, as a keyboard on an iPad does; also `tab`, `shift+tab`, `escape`, `return`, `space`, `up`, `down`, `left`, `right`, `f6`. The page hears them only while a text field has the focus (`heard` in steps.jsonl): WebKit drops made-up presses elsewhere, though the web view holds the keys. Tab and arrows on a page: `npm run look -- PAGE --pad --keys`, or a real keyboard. Neither the list that holding ⌘ shows nor the iPad's menu bar comes up this way: those need a real keyboard |
| `see:words` `gone:words` `wait:2` | waits |
| `turn:landscape` `leave:2` `again` | turns it; goes to the home screen and back; ends the app in front and starts it |
| `weigh` | writes `weigh-N.json`: what the page asked of the shell and its database, the timers that fired and how long it could not answer, since the last `weigh` or the start (`frontend/scripts/look-ios/weigh.js`) |
| `ended` | leaves the app, and starts it after iOS has ended it |
| `cut:0.3,words` | types them, ends the app that many seconds after the last key, and starts it |
| `away:0,words` | types them, leaves for the home screen at once, ends the app there after that many seconds, and starts it |
| `go:/route` `set:key=value` | the address, or a setting in the web storage, without a finger |
| `names` | writes what is on the screen, by name, to `frontend/.cache/look-ios/look.log` |

## The thought, always

After a change to the dock, the tabs or New Note: one touch must end in a note that takes typing, the second and third time too, and the note must be there again after iOS ended the app. `type` fails when nothing has the focus.

```bash
npm run look:ios -- --build "/@Create note@type:Milk@see:Milk@ended@see:Milk" "/settings@Create note@type:Bread@Dismiss keyboard@Create note@type:Rye@Dismiss keyboard@go:/@Create note@type:Oats"
```

## How it is made

- `frontend/scripts/look-ios/LookUITests.swift` is a UI test in a small project of its own, never a part of the app's. It finds the installed app by its bundle id.
- `lookAskBlock.ts` is the page's half: it answers through two files in the app's own Documents, and only a build made with `VITE_LTM_LOOK_START=1` has it, which no ship sets.
- `--build` writes over `frontend/ios/App/CapApp-SPM/Package.swift` and `frontend/src/data/aiModelPrices.json`, and puts them back. `--build-shell` builds only the Swift part.
- A narrow iPad window: `drag:1027,1371>520,1371` takes the window by its corner; it grows and shrinks about its middle. The device remembers the size for the next run, so set it back at the end: a tap on the window's three small dots, then on the green one.
- An unsigned build has no Keychain, so a few new messages in the debug console are expected.
