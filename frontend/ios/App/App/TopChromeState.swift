import Foundation
import Combine
import SwiftUI
import CoreGraphics
import UIKit

struct TopChromeTabItem: Identifiable, Decodable, Equatable {
    let id: String
    let label: String
    let active: Bool
}

final class TopChromeState: ObservableObject {
    @Published var title: String = TopChromeState.appDisplayName

    /// This copy's name, as on the home screen (docs/reference/APP-IDENTITY.md).
    static let appDisplayName = Bundle.main.object(forInfoDictionaryKey: "CFBundleDisplayName") as? String ?? "Thinking Space"
    @Published var isVisible: Bool = true
    @Published var activeNavItemId: String? = nil
    @Published var isTopBarCollapsed: Bool = false

    /// True when the web reports the content under the status bar is dark
    /// (Home's night backdrop, dark app theme). Flips the status-bar glyphs
    /// to light and renders the top scrim in its dark appearance.
    @Published var isTopBarDark: Bool = false
    /// Suppresses the status-bar scrim for pages that paint their own opaque
    /// strip up there (New Note). The scrim keeps the clock legible over
    /// content scrolling beneath it; over opaque paper it is just a smudge.
    @Published var isTopScrimHidden: Bool = false
    /// The theme's page colour, from the web (`topScrimColor`, checked as
    /// `#rrggbb` in TopChromePlugin). The veil paints it under its material:
    /// a native blur cannot read the web page, so without it the veil showed
    /// the material's own grey, a light strip over dark pages. nil = not
    /// reported yet, the bare material as before.
    @Published var topScrimColor: Color? = nil
    @Published var isBottomBarCollapsed: Bool = false
    @Published var showSearch: Bool = true
    @Published var showTools: Bool = true
    @Published var toolsBadgeCount: Int = 0
    @Published var canToggleSidebar: Bool = true
    @Published var sidebarToggleActive: Bool = false
    @Published var sidebarToggleLabel: String = "Show Navigation"
    @Published var canToggleHeader: Bool = false
    @Published var headerToggleLabel: String = "Toggle Header"
    @Published var tabs: [TopChromeTabItem] = []

    /// Live thumbnails for the Safari-style tab grid, keyed by tab id.
    /// Captured from the WKWebView right before the switcher presents, so
    /// each tab accumulates a real snapshot as the user visits it. Purely
    /// in-memory — closed tabs are pruned at capture time.
    @Published var tabSnapshots: [String: UIImage] = [:]
    @Published var isBottomBarHidden: Bool = false
    @Published var canRefresh: Bool = true

    /// True while a vault sync is in flight on the web side (past its
    /// visibility threshold). Spins the refresh affordances in the chrome —
    /// the pill IS the sync indicator, mirroring Electron's
    /// SyncRefreshButtonBlock.
    @Published var syncActive: Bool = false

    /// Processed/total file counts for the in-flight sync (0 = indeterminate).
    @Published var syncCompleted: Int = 0
    @Published var syncTotal: Int = 0

    /// 0..1 fraction when the running sync reports totals; nil while
    /// indeterminate (drives the sweeping arc instead of a fixed one).
    var syncProgress: Double? {
        guard syncTotal > 0 else { return nil }
        return min(1, max(0, Double(syncCompleted) / Double(syncTotal)))
    }
    @Published var canSync: Bool = true
    @Published var canRebuild: Bool = true
    @Published var canGitCommit: Bool = false
    @Published var canGitPush: Bool = false
    @Published var drawerProgress: CGFloat = 0

    /// The person's own tabs as JSON (PersonalRailTab). nil until React
    /// reports — RailState then keeps showing what the last launch reported.
    @Published var personalTabsPayload: String? = nil

    /// Route ids of the optional rail tabs this web build has (Reading,
    /// Reading). nil until React reports — RailState then keeps showing
    /// what the last launch reported.
    @Published var optionalNavItemIds: [String]? = nil

    /// True when the native push-navigation stack has more than one entry
    /// — i.e., the user has drilled into content and a back action is
    /// meaningful. Drives the morph from hamburger → chevron-back on the
    /// bottom chrome's drawer toggle button.
    @Published var canGoBack: Bool = false

    /// iPad landscape runs the web app in desktop layout, where the React
    /// nav rail is visible — the native drawer (and its hamburger) would be
    /// a redundant second nav, so both hide. Set by RootShellViewController
    /// from view bounds on every layout pass; always false on iPhone.
    @Published var isPadLandscape: Bool = false

    /// An iPad window made too small for the bar's full row.
    @Published var isPadNarrow: Bool = false
    /// The room the system's window buttons take at the left of a window that does not fill the
    /// iPad's screen; 0 when it does.
    @Published var padWindowControlsWidth: CGFloat = 0
}
