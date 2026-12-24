import SwiftUI

/// The rows of the bars' one menu, for the iPhone and the iPad.
struct ChromeMenuItems: View {
    @ObservedObject var state: TopChromeState
    let actions: ChromeActions
    /// Only where the bar itself has no button for it.
    let withSearch: Bool
    let withRefresh: Bool

    var body: some View {
        if withSearch && state.showSearch {
            Button(action: actions.onSearchTap) {
                Label("Search", systemImage: "magnifyingglass")
            }
        }

        if state.canToggleHeader {
            Button(action: actions.onHeaderToggleTap) {
                Label(state.headerToggleLabel, systemImage: "switch.2")
            }
        }

        Button(action: actions.onDebugTap) {
            Label("Debug Console", systemImage: "ladybug")
        }

        if withRefresh {
            Button(action: actions.onRefreshTap) {
                Label("Refresh Workspace", systemImage: "arrow.clockwise")
            }
            .disabled(!state.canRefresh)
        }

        Button(action: actions.onSyncTap) {
            Label("Sync Folder", systemImage: "arrow.triangle.2.circlepath")
        }
        .disabled(!state.canSync)

        Button(action: actions.onRebuildTap) {
            Label("Rebuild Index + Cache", systemImage: "externaldrive")
        }
        .disabled(!state.canRebuild)

        if state.canGitCommit {
            Divider()

            Button(action: actions.onGitCommitTap) {
                Label("Git Commit", systemImage: "checkmark.circle")
            }
        }

        if state.canGitPush {
            Button(action: actions.onGitPushTap) {
                Label("Git Push", systemImage: "arrow.up.circle")
            }
        }
    }
}
