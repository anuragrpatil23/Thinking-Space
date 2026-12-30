import Foundation
import Capacitor
import UIKit

/// Keeps the display awake while the user is reading (GoodNotes-style), and says how the battery stands.
///
/// The Screen Wake Lock web API is not available inside WKWebView, so the only
/// way to hold the display on is the native `isIdleTimerDisabled` flag.
///
/// The flag is put back at each moment iOS may have dropped it: the window coming to the front (in an
/// app with scenes the app's own notification is not enough), and Low Power Mode going on or off, which
/// shortens Auto-Lock to 30 seconds. It is set off and on again, because setting what it already is does nothing.
///
/// Lease counting lives on the JS side (`screenWakeLockBlock`); this plugin is
/// a dumb setter so the native surface stays one boolean.
@objc(IdleTimerPlugin)
public class IdleTimerPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "IdleTimerPlugin"
    public let jsName = "IdleTimer"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "setEnabled", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "power", returnType: CAPPluginReturnPromise),
    ]

    /// Mirrors the JS-side lease state so it can be put back.
    private var wantsAwake = false

    override public func load() {
        let center = NotificationCenter.default
        for name in [UIApplication.didBecomeActiveNotification, UIScene.didActivateNotification, .NSProcessInfoPowerStateDidChange] {
            center.addObserver(self, selector: #selector(putBack), name: name, object: nil)
        }
        for name in [UIDevice.batteryLevelDidChangeNotification, UIDevice.batteryStateDidChangeNotification, .NSProcessInfoPowerStateDidChange] {
            center.addObserver(self, selector: #selector(tellPower), name: name, object: nil)
        }
    }

    deinit {
        NotificationCenter.default.removeObserver(self)
    }

    @objc func setEnabled(_ call: CAPPluginCall) {
        let enabled = call.getBool("enabled") ?? false
        DispatchQueue.main.async {
            self.wantsAwake = enabled
            UIApplication.shared.isIdleTimerDisabled = enabled
            call.resolve(["enabled": enabled])
        }
    }

    /// How the battery stands now; from the first call on, `power` events tell when that changes.
    @objc func power(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            UIDevice.current.isBatteryMonitoringEnabled = true
            call.resolve(self.powerNow())
        }
    }

    /// The power notification comes on any thread.
    @objc private func putBack() {
        DispatchQueue.main.async {
            guard self.wantsAwake else { return }
            UIApplication.shared.isIdleTimerDisabled = false
            UIApplication.shared.isIdleTimerDisabled = true
        }
    }

    @objc private func tellPower() {
        DispatchQueue.main.async {
            guard UIDevice.current.isBatteryMonitoringEnabled else { return }
            self.notifyListeners("power", data: self.powerNow())
        }
    }

    /// `level` in percent, -1 where the device does not say (the Simulator).
    private func powerNow() -> [String: Any] {
        let device = UIDevice.current
        return [
            "level": device.batteryLevel < 0 ? -1 : Int((device.batteryLevel * 100).rounded()),
            "charging": device.batteryState == .charging || device.batteryState == .full,
            "lowPower": ProcessInfo.processInfo.isLowPowerModeEnabled,
            "brightness": Int((UIScreen.main.brightness * 100).rounded()),
        ]
    }
}
