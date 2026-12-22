# A copy's own name and icon

Every copy of Thinking Space is built from source on its owner's machine, so each can carry its own name and icon: in the Dock, Finder, the menu bar, the iPhone and iPad home screen, the window title, above the greeting on Home, and in Settings ▸ About ("Maya's Desk, built on Thinking Space platform"). The platform underneath is the Thinking Space platform, "Thinking Space" for short. Profiles have their own names inside the app and are not affected.

## The file

`app-identity.json`, at the top of the person's private repository: `frontend/src/personal_extension/my-tabs/`, or `thinkingspace-personal/` for the app's owner. Both are ignored by the public repository, so a name is never committed there. If both exist, `my-tabs/` is the one read.

```json
{
  "name": "Maya's Desk",
  "shortName": "Desk",
  "icon": "icon.png",
  "bundleId": "com.thinkingspace.copy-1a2b3c4d5e"
}
```

| Key | What it is |
|---|---|
| `name` | The app's name, at most 40 characters. Not allowed: `/ \ : * ? " < > \| $` and backticks. |
| `shortName` | The name under the icon on the iPhone and iPad, which cut long ones. Without it, `name`. |
| `icon` | A square PNG at least 1024 pixels wide, its path taken from this file. Fill the whole square: the Mac's rounded shape and margin are drawn for you, and iOS cuts its own corners. A picture with clear corners is taken to have its own shape, and the Mac uses it as it is. |
| `bundleId` | Written once by `npm run app:identity -- --init`. **Never edit it.** |

Every key is optional. **No file means plain Thinking Space, exactly as shipped.** A mistake in the file stops the build and says what is wrong; it never builds under another name.

A change shows after the next ship (`checkpoint-ship.sh`, `checkpoint-ship-ios.sh`), not before. `npm run app:identity` (in `frontend/`) says what the next build will be called. `TS_APP_IDENTITY_FILE=<path>` tries another file without setting it.

Installers made for other people (`./build.sh mac`, `win`, `linux`, and the `electron:make` scripts) and the public web site ignore the file. `TS_APP_IDENTITY=personal ./build.sh win` keeps the name, for someone whose own copy is on Windows or Linux.

## What never changes

| What | Value | Why it is fixed |
|---|---|---|
| Data folder (Mac) | `~/Library/Application Support/thinking-space` | Settings, linked folders, saved secrets, schedules. |
| Keychain entry | `thinking-space Safe Storage`, account `thinking-space Key` | Holds the key to everything `safeStorage` encrypted: the GitHub token, tab secrets, document passwords, the mail login. |
| Bundle id | `com.anurag.thinking-space`, or the one `--init` made | On the iPhone the app's data lives under it: a new id is a new, empty app. On the Mac the Keychain entry and the privacy permissions check it. |

Electron names the first two after `app.getName()`: the package file's `productName` if it has one, else its `name`. Electron-builder's own `productName` setting is a different thing: it names the bundle and is not written into the package file. So:

- `electron/package.json` keeps `"name": "thinking-space"` and never gets a `productName`.
- `appIdentityPinBlock.ts`, the first import in `electron/src/index.ts`, sets both back if they are ever different.
- For a name to show, the main process uses `displayNameBlock()` (from `appDisplayName`, which the build adds to the package file) and the web code `APP_NAME_BLOCK`. Never `app.setName`.

What checks it:

- `checkpoint-ship.sh` runs `scripts/check-app-identity.cjs` on the built app and compares its bundle id, before anything is installed. The iPhone ship compares the id and the name.
- Each ship writes the bundle id to `~/.thinking-space/app-identity.json`. A later build with another id is refused, for example from a checkout without the private repository.
- `frontend/tests/appIdentity.test.ts`.

A login Keychain can also hold a `Thinking Space Safe Storage`. A development Electron made it; the installed app does not use it (measured 2026-12-22: only `thinking-space Safe Storage` lists `/Applications/Thinking Space.app`).

## How each build takes it

`frontend/scripts/app-identity.cjs` reads and checks the file; everything else asks it.

| Build | How |
|---|---|
| Mac app | `electron/electron-builder.config.cjs` puts name, icon and bundle id over `electron-builder.config.json` |
| iPhone and iPad | `--ios` writes `ios/Identity.personal.xcconfig` and `PersonalAppIcon.appiconset`, both ignored by git; `ios/Identity.xcconfig` holds the ordinary values and includes the personal file, so a build from the Xcode window gets the name too |
| Web bundle | `appIdentityPlugin.ts`: the title, the small icon, and the values in `appNameBlock.ts` |
| Icons | `app-icons.swift` draws the three from the one picture, into `.cache/app-identity/` |

## When the name changes

The app in `/Applications` is a file with the app's name, so a rename moves it. The Mac ship finds the old one by its bundle id, keeps a copy in `~/.thinking-space/backup/`, installs the new one and removes the old. At its first launch the renamed app points at its new place: the `thinkspc` command, the scheduled jobs, and Claude Code's status line if it was connected. An icon the person had kept in the Dock still points at the old app: they drag the new one in once.
