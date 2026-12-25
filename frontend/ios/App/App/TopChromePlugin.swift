import Foundation
import Capacitor
import SwiftUI

@objc(TopChromePlugin)
public class TopChromePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "TopChromePlugin"
    public let jsName = "TopChrome"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "setState", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "show", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "hide", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "addListener", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "removeAllListeners", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pushNavigation", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "popNavigation", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "didCommitNavigation", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setNavigationStack", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "leavingTab", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "forgetTabPicture", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "haptic", returnType: CAPPluginReturnPromise),
    ]

    var chromeState: TopChromeState?

    // MARK: - Native push navigation bridge

    /// Forwarded to RootShellViewController to drive PushNavigationCoordinator.
    var onPushRequest: ((String) -> Void)?
    var onPopRequest: (() -> Void)?
    /// A tab is about to go from the front: its id, and whether something of the page's own lies over it.
    /// True when its picture was taken only now.
    var onLeavingTab: ((String, Bool) -> Bool)?
    var onSetNavigationStack: (([String]) -> Void)?

    /// Pending completion stored between `requestRender` (Swift→React event)
    /// and `didCommitNavigation` (React→Swift call). Cleared on commit.
    /// Tuple: (expected path, completion to fire).
    private var pendingNavCommit: (path: String, completion: () -> Void)?

    /// Exactly `#rrggbb`, or nothing: the web view is untrusted (SECURITY.md).
    static func pageColor(fromHex hex: String) -> Color? {
        guard hex.count == 7, hex.first == "#",
              let value = UInt32(hex.dropFirst(), radix: 16),
              hex.dropFirst().allSatisfy(\.isHexDigit) else { return nil }
        return Color(
            red: Double((value >> 16) & 0xFF) / 255,
            green: Double((value >> 8) & 0xFF) / 255,
            blue: Double(value & 0xFF) / 255
        )
    }

    @objc func setState(_ call: CAPPluginCall) {
        let title = call.getString("title")
        let isVisible = call.getBool("visible")
        let activeNavItemId = call.getString("activeNavItemId")
        let topBarCollapsed = call.getBool("topBarCollapsed")
        let topBarDark = call.getBool("topBarDark")
        let topScrimHidden = call.getBool("topScrimHidden")
        let keyboardDone = call.getBool("keyboardDone")
        let topScrimColor = call.getString("topScrimColor")
        let bottomBarCollapsed = call.getBool("bottomBarCollapsed")
        let showSearch = call.getBool("showSearch")
        let canToggleSidebar = call.getBool("canToggleSidebar")
        let sidebarToggleActive = call.getBool("sidebarToggleActive")
        let sidebarToggleLabel = call.getString("sidebarToggleLabel")
        let tabsPayload = call.getString("tabsPayload")
        let pageLook = call.getString("pageLook")
        let bottomBarHidden = call.getBool("bottomBarHidden")
        let menuOpen = call.getBool("menuOpen")
        let canRefresh = call.getBool("canRefresh")
        let syncActive = call.getBool("syncActive")
        let syncCompleted = call.getInt("syncCompleted")
        let syncTotal = call.getInt("syncTotal")
        let personalTabsPayload = call.getString("personalTabsPayload")
        let optionalNavItemIds = call.getString("optionalNavItemIds")

        DispatchQueue.main.async {
            guard let state = self.chromeState else {
                call.resolve()
                return
            }

            if let title, !title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                state.title = title
            }
            if let isVisible {
                state.isVisible = isVisible
            }
            if call.options.keys.contains("activeNavItemId") {
                state.activeNavItemId = activeNavItemId?.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty == false
                    ? activeNavItemId
                    : nil
            }
            if let topBarCollapsed {
                state.isTopBarCollapsed = topBarCollapsed
            }
            if let topBarDark {
                state.isTopBarDark = topBarDark
            }
            if let keyboardDone {
                state.showsKeyboardDone = keyboardDone
            }
            if let topScrimHidden {
                state.isTopScrimHidden = topScrimHidden
            }
            // "" clears it (a page with its own picture under the clock); anything
            // but #rrggbb is ignored.
            if let topScrimColor {
                if topScrimColor.isEmpty {
                    state.topScrimColor = nil
                } else if let color = Self.pageColor(fromHex: topScrimColor) {
                    state.topScrimColor = color
                }
            }
            if let bottomBarCollapsed {
                state.isBottomBarCollapsed = bottomBarCollapsed
            }
            if let showSearch {
                state.showSearch = showSearch
            }
            if let canToggleSidebar {
                state.canToggleSidebar = canToggleSidebar
            }
            if let sidebarToggleActive {
                state.sidebarToggleActive = sidebarToggleActive
            }
            if let sidebarToggleLabel, !sidebarToggleLabel.isEmpty {
                state.sidebarToggleLabel = sidebarToggleLabel
            }
            if let pageLook { state.pageLook = pageLook }
            if let tabsPayload {
                state.tabs = self.decodeTabs(from: tabsPayload)
                state.tabPictures.keepOnly(state.tabs)
            }
            if let bottomBarHidden {
                state.isBottomBarHidden = bottomBarHidden
            }
            if let menuOpen { state.isMenuOpen = menuOpen }
            if let canRefresh {
                state.canRefresh = canRefresh
            }
            if let syncActive {
                state.syncActive = syncActive
            }
            if let syncCompleted {
                state.syncCompleted = max(0, syncCompleted)
            }
            if let syncTotal {
                state.syncTotal = max(0, syncTotal)
            }
            if let personalTabsPayload, state.personalTabsPayload != personalTabsPayload {
                state.personalTabsPayload = personalTabsPayload
            }

            // Comma-joined route ids; empty is meaningful (this build has none).
            if let optionalNavItemIds {
                let ids = optionalNavItemIds
                    .split(separator: ",")
                    .map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
                    .filter { !$0.isEmpty }
                if state.optionalNavItemIds != ids {
                    state.optionalNavItemIds = ids
                }
            }

            call.resolve()
        }
    }

    /// What the page asks to be felt, by name (hapticBlock.ts). Anything else is silent.
    @objc func haptic(_ call: CAPPluginCall) {
        let kind = call.getString("kind")
        DispatchQueue.main.async {
            switch kind {
            case "tick": UISelectionFeedbackGenerator().selectionChanged()
            case "hold": UIImpactFeedbackGenerator(style: .medium).impactOccurred()
            case "delete": UINotificationFeedbackGenerator().notificationOccurred(.success)
            default: break
            }
            call.resolve()
        }
    }

    /// Answers with the time the picture was taken, in the page's own clock (`Date.now()`): one taken
    /// after the next tab was drawn is not of this tab, and the page then has it forgotten. 0 when there was nothing left to take.
    @objc func leavingTab(_ call: CAPPluginCall) {
        guard let tabId = call.getString("tabId") else { return call.reject("tabId is required") }
        let covered = call.getBool("covered") ?? false
        DispatchQueue.main.async {
            let takenNow = self.onLeavingTab?(tabId, covered) ?? false
            call.resolve(["at": takenNow ? Date().timeIntervalSince1970 * 1000 : 0])
        }
    }

    @objc func forgetTabPicture(_ call: CAPPluginCall) {
        guard let tabId = call.getString("tabId") else { return call.reject("tabId is required") }
        DispatchQueue.main.async {
            self.chromeState?.tabPictures.forget(tabId)
            call.resolve()
        }
    }

    @objc func show(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.chromeState?.isVisible = true
            call.resolve()
        }
    }

    @objc func hide(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.chromeState?.isVisible = false
            call.resolve()
        }
    }

    func emitMenuTap() {
        notifyListeners("topChromeMenuTap", data: [:])
    }

    func emitSearchTap() {
        notifyListeners("topChromeSearchTap", data: [:])
    }

    func emitRefreshTap() {
        notifyListeners("topChromeRefreshTap", data: [:])
    }

    func emitSidebarToggleTap() {
        notifyListeners("topChromeSidebarToggleTap", data: [:])
    }

    func emitPressOutside() {
        notifyListeners("topChromePressOutside", data: [:])
    }

    func emitCreateTap() {
        notifyListeners("topChromeCreateTap", data: [:])
    }

    func emitNewTabTap() {
        notifyListeners("topChromeNewTabTap", data: [:])
    }

    func emitExpandBottomTap() {
        notifyListeners("topChromeExpandBottomTap", data: [:])
    }

    func emitSelectTab(tabId: String) {
        notifyListeners("topChromeSelectTab", data: ["tabId": tabId])
    }

    func emitCloseTab(tabId: String) {
        notifyListeners("topChromeCloseTab", data: ["tabId": tabId])
    }

    func emitNavItemTap(navItemId: String) {
        notifyListeners("topChromeNavItemTap", data: ["navItemId": navItemId])
    }

    // MARK: - Navigation: Swift → React events (emitted by bridge conformance)

    private func emitNavRequestRender(path: String, direction: String) {
        notifyListeners("topChromeNavRequestRender", data: ["path": path, "direction": direction])
    }

    private func emitNavDidFinish(path: String) {
        notifyListeners("topChromeNavDidFinish", data: ["path": path])
    }

    // MARK: - Navigation: React → Swift entry points

    @objc func pushNavigation(_ call: CAPPluginCall) {
        guard let path = call.getString("path"),
              !path.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
            call.reject("path is required")
            return
        }
        DispatchQueue.main.async {
            self.onPushRequest?(path)
            call.resolve()
        }
    }

    @objc func popNavigation(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.onPopRequest?()
            call.resolve()
        }
    }

    @objc func didCommitNavigation(_ call: CAPPluginCall) {
        let path = call.getString("path")
        DispatchQueue.main.async {
            guard let pending = self.pendingNavCommit else {
                NSLog("[TopChromePlugin] didCommitNavigation but no pending commit (path=%@)", path ?? "<nil>")
                call.resolve()
                return
            }
            if let path, path != pending.path {
                NSLog("[TopChromePlugin] didCommitNavigation path mismatch: got %@, expected %@", path, pending.path)
                // Fire anyway — the coordinator's isAnimating flag prevents
                // races, so mismatch here means a stale event we should drop.
                call.resolve()
                return
            }
            self.pendingNavCommit = nil
            pending.completion()
            call.resolve()
        }
    }

    @objc func setNavigationStack(_ call: CAPPluginCall) {
        guard let stack = call.getArray("stack") as? [String] else {
            call.reject("stack is required (array of paths)")
            return
        }
        DispatchQueue.main.async {
            self.onSetNavigationStack?(stack)
            call.resolve()
        }
    }

    // Note: `decodeTabs` follows. The PushNavigationBridge conformance lives
    // in an extension at the bottom of this file so the class body stays
    // focused on Capacitor surface area.

    private func decodeTabs(from payload: String) -> [TopChromeTabItem] {
        guard let data = payload.data(using: .utf8) else {
            return []
        }

        do {
            return try JSONDecoder().decode([TopChromeTabItem].self, from: data)
        } catch {
            NSLog("[TopChromePlugin] Failed to decode tabs payload: %@", error.localizedDescription)
            return []
        }
    }
}

// MARK: - PushNavigationBridge conformance

extension TopChromePlugin: PushNavigationBridge {
    func requestRender(path: String, direction: PushNavigationDirection, completion: @escaping () -> Void) {
        DispatchQueue.main.async {
            if self.pendingNavCommit != nil {
                NSLog("[TopChromePlugin] requestRender %@ while another commit pending — replacing", path)
            }
            self.pendingNavCommit = (path: path, completion: completion)
            self.emitNavRequestRender(path: path, direction: direction.rawValue)
        }
    }

    func notifyDidFinish(path: String) {
        DispatchQueue.main.async {
            self.emitNavDidFinish(path: path)
            // Another page stands there now: VoiceOver begins at its top.
            UIAccessibility.post(notification: .screenChanged, argument: nil)
        }
    }
}
