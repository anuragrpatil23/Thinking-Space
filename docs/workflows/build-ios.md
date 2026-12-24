# Building for iOS (iPad / iPhone)

**Use when:** building, running or installing the iPhone / iPad app.

## Prerequisites

- macOS with Xcode 15+ installed
- Apple Developer account (free works for simulator testing)
- Node.js 18+
- CocoaPods (`sudo gem install cocoapods`)

## Quick Start

```bash
cd frontend

# Build the web app and sync to iOS project
npm run build:ios

# Open in Xcode
npm run package:ios
```

This opens the Xcode project. From there you can run on a simulator or connected device.

## iCloud Setup (Required for iCloud Vault Storage)

The app supports storing the vault in iCloud Drive for cross-device sync. This requires additional Xcode configuration:

### 1. Enable iCloud Capability

1. Open `frontend/ios/App/App.xcodeproj` in Xcode
2. Select the **App** target in the project navigator
3. Go to **Signing & Capabilities** tab
4. Click **+ Capability** and add **iCloud**
5. Check **iCloud Documents**
6. Under Containers, click **+** and add: `iCloud.com.anurag.thinking-space`

### 2. Verify Entitlements

After enabling iCloud, Xcode creates `App.entitlements` with:

```xml
<key>com.apple.developer.icloud-container-identifiers</key>
<array>
    <string>iCloud.com.anurag.thinking-space</string>
</array>
<key>com.apple.developer.ubiquity-container-identifiers</key>
<array>
    <string>iCloud.com.anurag.thinking-space</string>
</array>
```

### 3. Native Plugin Registration

Folder selection is implemented by `FolderPickerPlugin` in `frontend/ios/App/App/AppDelegate.swift`.
It is registered manually from `LTMBridgeViewController.capacitorDidLoad()`.

Apple Pencil native bridge is implemented by `PencilEventsPlugin` in the same file and is also
registered from `LTMBridgeViewController.capacitorDidLoad()`.

`frontend/ios/App/App/Base.lproj/Main.storyboard` must use `LTMBridgeViewController` (module: `App`) as the bridge view controller class.

### 4. PencilEvents Plugin Contract (Capacitor iOS only)

JS plugin name: `PencilEvents`

Methods:
- `start(): Promise<{ monitoring: boolean }>`: attaches native Pencil interaction + sampling recognizer.
- `stop(): Promise<{ monitoring: boolean }>`: detaches listeners and stops sampling.
- `status(): Promise<{ monitoring: boolean; supportsPencilInteraction: boolean }>`

Events:
- `pencilDoubleTap`
  - `timestamp: number` (epoch ms)
  - `preferredAction: "switchPrevious" | "switchEraser" | "showColorPalette" | "ignore" | "unknown"`
- `pencilMetrics`
  - `phase: "began" | "moved" | "ended" | "cancelled"`
  - `timestamp: number` (epoch ms)
  - `force?: number`
  - `maxForce?: number`
  - `normalizedPressure?: number` (0..1 clamp)
  - `altitudeAngle?: number` (radians)
  - `azimuthAngle?: number` (radians)
  - `locationX?: number`
  - `locationY?: number`

Frontend integration path: `frontend/src/services/orchestrators/pencilBridgeOrch.ts`. Nothing calls
it: drawings had it behind a switch that was always off, taken out 2026-12-24.

## Building for Simulator

1. In Xcode, select an iPad or iPhone simulator from the device dropdown
2. Press **Cmd+R** to build and run
3. On first launch, the app will prompt for vault folder selection (local or iCloud Drive)

## Building for Device

1. Connect your iOS device
2. In Xcode, select your device from the dropdown
3. Under Signing & Capabilities, select your development team
4. Press **Cmd+R** to build and run

## Another iPhone app beside this one

With free signing every app runs out after 7 days. The renewal job of this repository
(`scripts/ios-auto-renew.sh`) keeps any app alive; the app's own `build.sh` has to do five things:

1. **Never let Xcode sign on a locked Mac.** It deletes the signed-in Apple ID. Check `ioreg` first
   and run `xcodebuild` under `caffeinate -dis` (or call `scripts/ios-signing-guard.sh`).
2. **Build for the device in `DEVICE_ID`**, always into the same folder: a profile covers one device.
3. **`--no-install` builds and signs only.** The renewal job uses that to get a new profile.
4. **After it installed, say so:** `ios-auto-renew.sh --installed <bundle id> <udid> <the signed .app>`.
   Renewals then put this very copy back. Without it they install what the folder holds at that
   moment, half-done work too.
5. **Stop at the first failure** (`set -euo pipefail`), so that nothing old is installed as new.

Then add the app to `~/.thinking-space/ios-auto-renew.json` (the shape is at the top of the
script) and look with `ios-auto-renew.sh --status`.

## TestFlight Distribution

1. In Xcode, select **Product > Archive**
2. In the Organizer, click **Distribute App**
3. Choose **App Store Connect** > **Upload**
4. In App Store Connect, add the build to a TestFlight group

## Troubleshooting

### "iCloud is not available"
- Ensure the device is signed in to iCloud (Settings > Apple ID > iCloud)
- Ensure iCloud Drive is enabled
- The iCloud container may take a few minutes to provision on first use

### Web assets not updating
Run `npm run build:ios` again to rebuild and re-sync the web assets.

### Plugin not found
After modifying bridge/plugin Swift code, run:
```bash
cd frontend
npx cap sync ios
```
