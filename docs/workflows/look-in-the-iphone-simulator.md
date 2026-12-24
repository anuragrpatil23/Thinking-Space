# Look at it in the iPhone Simulator

**Only when the person asks for it, or a fault shows nowhere else.** Never a step of every change or of a ship: it takes long and costs much of their plan.

**Use when:** a change shows only in the real iPhone app: the native dock and top veil, the on-screen keyboard, the drawer. For the layout of a page, `npm run look -- --phone` is enough ([see-it-on-screen.md](see-it-on-screen.md)).

Build it for the Simulator from your own checkout, with no signing and no ship:

```bash
cd frontend
VITE_LTM_LOOK_START=1 npm run build:ios          # the web build, synced into ios/
xcodebuild -project ios/App/App.xcodeproj -scheme App -sdk iphonesimulator \
  -destination 'id=<device id>' -derivedDataPath <scratch>/dd CODE_SIGNING_ALLOWED=NO build
xcrun simctl boot <device id>; xcrun simctl install <device id> <scratch>/dd/Build/Products/Debug-iphonesimulator/App.app
```

Give it a made-up vault, never the real one or iCloud. Write the files of `frontend/scripts/look/fixtureVault.mjs`
into the app's own Documents (`xcrun simctl get_app_container <device> com.anurag.thinking-space data`),
for example as `Documents/LookVault`. Then, with the app stopped, set two keys in its web storage
(`Library/WebKit/<bundle id>/WebsiteData/Default/*/*/LocalStorage/localstorage.sqlite3`, table
`ItemTable`, values UTF-16LE): `ltm-vault-root` = `LookVault`, a path relative to Documents. Then set
`ltm-look-start-route` to the page to open, such as `/thinking-space?file=Every%20shape.md` or `/settings?tab=ai` (as in the routes: the web's `/thinking-space` prefix is not part of it). Only a
build made with `VITE_LTM_LOOK_START=1` reads that key (`main.tsx`). Such a build also runs `ltm-look-steps`, a JSON list of what a finger would do (`wait`, `scroll` the shell's main, `go` to an address as a tile does, `click` the button of that name), and writes what the shell looked like after each to `ltm-look-result` (`lookStepsBlock.ts`): read it from the same database once the app is stopped. Launch with `xcrun simctl launch`
and photograph with `xcrun simctl io <device> screenshot`. The build rewrites
`ios/App/CapApp-SPM/Package.swift` and `src/data/aiModelPrices.json`: restore them before you commit.
