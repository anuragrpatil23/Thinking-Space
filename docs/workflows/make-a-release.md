# Make a release (the Mac and Windows downloads)

**Use when:** the person who owns the app wants a new version on GitHub Releases for other people to
download. To put a change in their own installed app, use [ship-a-checkpoint.md](ship-a-checkpoint.md).

An agent builds, checks and writes the notes. **The person publishes**, after saying yes to the exact
files and the exact notes. No tag, upload or draft release before that.

## 1. Build

The version is in `frontend/package.json` and `frontend/electron/package.json`: raise both, and
[the iPhone's](build-ios.md) (`tests/iosVersionParity.test.ts` compares them). Commit, then:

```bash
./scripts/release-build.sh
```

It takes a few minutes at most and leaves this in `frontend/electron/dist-release/<version>/`:

| File | For |
|---|---|
| `Thinking.Space-<version>-arm64.dmg` | Apple Silicon (M1 and later) |
| `Thinking.Space-<version>-x64.dmg` | Intel |
| `Thinking.Space.Setup.<version>-x64.exe` | Windows, x64 |
| `SHA256SUMS.txt` | checking a download |

What to know about it:

- **It builds the last commit in a copy of its own.** The private folders (`thinkingspace-personal/`,
  `my-tabs/`) are ignored by git, so they are not in that copy and cannot reach a public download.
  `./build.sh mac` builds the folder as it stands, private tabs included: never publish what it makes.
- **Two DMGs, not one universal.** Each is about 165 MB. A universal app carries both processors' Electron,
  so everybody would download about twice that to save one choice on the page.
- **Signed as a ship is** (Apple Development, else this Mac's own certificate), and not notarized. The
  certificate's name, with the Apple ID's email address, can be read in every copy.
- **The Windows installer is made on the Mac too**, from the same copy (electron-builder brings its own NSIS). Never publish what
  `npm run electron:make:win` makes: it packs the folder as it stands, private tabs included. It is not signed.
- `dist-release/` and not `dist/`: a ship empties `dist/`.
- It stops when a program in the app is not for the processor the app is for. Keep it so: a new package
  with an arm64-only binary would otherwise be found by somebody with an Intel Mac.

## 2. Check them

Open each DMG without showing it, and let the hidden test copy run the app that is in it, on a made-up vault:

```bash
hdiutil attach -nobrowse -readonly -mountpoint /private/tmp/ts-release <the .dmg>
cd frontend
npm run look:app -- --packed "/private/tmp/ts-release/Thinking Space.app"               # arm64: every check
npm run look:app -- --packed "/private/tmp/ts-release/Thinking Space.app" opens note    # x64
hdiutil detach /private/tmp/ts-release
```

On Apple Silicon the x64 app runs translated (Rosetta) and takes minutes, so the limits are four times
longer for it. `note` types, saves, quits, opens again and finds the words. Leave `quit` out for x64: it
types slower than the app saves, and the check expects the whole sentence to be unsaved.

Rosetta does not show how fast the app is on a real Intel Mac, how its graphics chip draws, or whether an
older macOS opens it. Say so in the report, and ask somebody with an Intel Mac to try it before calling it tested there.

**Nothing here runs Windows.** The script only proves that the installer was made and that every program in it is for
Windows x64. Whether it installs, opens and saves is not known until somebody tries it on a PC: say so in the report, and ask for that before calling it tested.

## 3. Which Macs

macOS 12 (Monterey) or later, on both processors: that is Electron 42's own minimum, and nothing of ours asks
for more. The build says it in `LSMinimumSystemVersion`, so an older macOS refuses to open the app and names
the version it needs. **Electron 44 and later need macOS 13**: moving to it drops Monterey, so say it in those notes.

There is no separate build for older Macs (decided 2026-12-24). So **every release says "macOS 12 (Monterey) or later"**, in
the notes (the text in step 4) and in the README's Download section, with the line for older Macs. After changing Electron,
read the number again, and change it in both places if it moved:

```bash
plutil -extract LSMinimumSystemVersion raw "<the .app>/Contents/Info.plist"
```

## 4. The notes

Start with this, then the highlights since the last tag (`git log v<last>..HEAD --oneline`), in words a
person who uses the app would use:

```markdown
## Downloads

- **Mac with Apple Silicon (M1 and later):** `Thinking.Space-X.Y.Z-arm64.dmg`
- **Mac with an Intel processor:** `Thinking.Space-X.Y.Z-x64.dmg`
- **Windows 10 or 11 (x64):** `Thinking.Space.Setup.X.Y.Z-x64.exe`
- **In your browser:** https://anuragrpatil23.github.io/Thinking-Space/ (no install, no AI)

**You need macOS 12 (Monterey) or later.** To see your version, open Apple menu > About This Mac. If it is below 12, check in Software Update whether Apple offers a newer macOS for that Mac; if not, sorry, the app cannot run there.

Not sure which download is yours? In the same window, "Chip" means Apple Silicon and "Processor" means Intel.

### The first time you open it on a Mac

Apple has not checked this app (it is not notarized), so macOS stops it the first time.

1. Open the DMG and drag Thinking Space to Applications.
2. Open it. macOS says it could not check the app. Click **Done**, not Move to Trash.
3. Open **System Settings > Privacy & Security**, scroll down to Security, and click **Open Anyway** next to Thinking Space. The button is there for about an hour after step 2.
4. Confirm with your password, and click **Open Anyway** once more.

You do this once for each version you download. On macOS 12 to 14 you can instead right-click the app and choose Open.

### On Windows

The installer is not signed, so Windows may say "Windows protected your PC". Click **More info**, then **Run anyway**.

`SHA256SUMS.txt` lists the checksums: `shasum -a 256 <file>` (Windows: `certutil -hashfile <file> SHA256`) should print the same.
```

Right-click, Open stopped working for such apps in macOS 15
([Apple's notice](https://developer.apple.com/news/?id=saqachfa); [Apple's steps](https://support.apple.com/en-us/102445)).
Only notarizing takes the warning away, and that needs a paid Apple Developer membership.

## 5. Publish (the person)

On GitHub: Releases > Draft a new release > new tag `vX.Y.Z` on the commit that was built (the script prints
it; it must be pushed) > paste the notes > drop in the two DMGs, the `.exe` and `SHA256SUMS.txt` > Publish.

The new `v…` tag also puts the web app on GitHub Pages again, from `main` (`.github/workflows/pages.yml`): the tag's run starts a second one
on `main`, since only `main` may deploy there. Look that the second one ended well: `gh run list --workflow pages.yml --limit 2`.

Afterwards change the links under Download in the repository's `README.md`, and download one DMG from the page
in a browser: only a downloaded file shows the warning the notes describe.
