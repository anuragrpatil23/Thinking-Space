import SwiftUI
import UIKit

/// The iPhone's dock: at the bottom, and one small chip while the page is scrolled.
struct PhoneBottomBarView: View {
    @ObservedObject var state: TopChromeState
    let actions: ChromeActions

    @State private var tabSwitcherPresented = false

    var body: some View {
        // Safari model (decided 2026-07-19): at rest the bar is hamburger/back
        // + tabs pill + side-panel toggle + search. On scroll everything
        // except the pill scale-fades away and the pill shrinks into a single
        // small CENTERED chip (badge + current tab name) — one object, two
        // states, like Safari's minimized address bar. Tapping the chip (or
        // scrolling up) springs the full bar back.
        let collapsed = state.isBottomBarCollapsed
        HStack(spacing: 8) {
            if collapsed {
                Spacer(minLength: 0)
            } else {
                drawerToggleButton
                    .transition(chromeButtonTransition)
                if state.canToggleSidebar {
                    sidebarToggleButton
                        .transition(chromeButtonTransition)
                }
            }
            morphingBottomPill
            if collapsed {
                Spacer(minLength: 0)
            } else {
                searchButton
                    .padding(6)
                    .background {
                        floatingChromeCapsule(solid: true)
                    }
                    .transition(chromeButtonTransition)
            }
        }
        .padding(.horizontal, NativeChromeMetrics.outerHorizontalPadding)
        .padding(.top, 4)
        .padding(.bottom, NativeChromeMetrics.bottomChromeBottomPadding)
        .animation(.spring(response: 0.34, dampingFraction: 0.86), value: state.isBottomBarCollapsed)
    }

    private var chromeButtonTransition: AnyTransition {
        .scale(scale: 0.6).combined(with: .opacity)
    }

    /// Search, one touch from every page (Anurag, 2026-12-24). A menu of repairs stood here before,
    /// with a red count only a developer could read: they are in Settings.
    private var searchButton: some View {
        bottomBarIconButton(systemName: "magnifyingglass", action: actions.onSearchTap, accessibilityLabel: "Search", enabled: true)
    }

    private var drawerToggleButton: some View {
        // Morphs between hamburger (≡) and back chevron (←) based on
        // canGoBack — the iOS-app pattern where the same chrome slot does
        // "open menu" at root and "go back" once you've drilled in.
        Button(action: {
            if state.canGoBack {
                actions.onBackTap()
            } else {
                actions.onDrawerToggleTap()
            }
        }) {
            DrawerOrBackIconView(canGoBack: state.canGoBack)
                .font(.system(size: 18, weight: .medium))
                .foregroundStyle(state.drawerProgress > 0.01 ? Color.accentColor : .primary)
                .frame(width: NativeChromeMetrics.iconButtonSize, height: NativeChromeMetrics.iconButtonSize)
                .fingerRoom(width: NativeChromeMetrics.iconButtonSize, height: NativeChromeMetrics.iconButtonSize)
        }
        .buttonStyle(.plain)
        .fingerRoomBack(width: NativeChromeMetrics.iconButtonSize, height: NativeChromeMetrics.iconButtonSize)
        .chromeName(
            state.canGoBack
                ? "Back"
                : (state.drawerProgress > 0.01 ? "Close navigation" : "Open navigation"),
            systemImage: state.canGoBack ? "chevron.backward" : "line.3.horizontal"
        )
        .padding(6)
        .background {
            floatingChromeCapsule(solid: true)
        }
        .animation(.easeInOut(duration: 0.22), value: state.canGoBack)
    }

    private var sidebarToggleButton: some View {
        // Mirrors Electron's SidebarChromeButtonBlock: toggles the current
        // page's side panel (explorer/chat list/etc), NOT the nav drawer.
        // Same icon language too — panel-close glyph while the panel is
        // open, plain panel glyph while collapsed.
        Button(action: actions.onSidebarToggleTap) {
            Image(systemName: state.sidebarToggleActive
                ? "rectangle.lefthalf.inset.filled.arrow.left"
                : "sidebar.left")
                .font(.system(size: 16, weight: .medium))
                .foregroundStyle(.primary)
                .frame(width: NativeChromeMetrics.iconButtonSize, height: NativeChromeMetrics.iconButtonSize)
                .fingerRoom(width: NativeChromeMetrics.iconButtonSize, height: NativeChromeMetrics.iconButtonSize)
        }
        .buttonStyle(.plain)
        .fingerRoomBack(width: NativeChromeMetrics.iconButtonSize, height: NativeChromeMetrics.iconButtonSize)
        .chromeName(state.sidebarToggleLabel, systemImage: "sidebar.left")
        .padding(6)
        .background {
            floatingChromeCapsule(solid: true)
        }
        .animation(.easeInOut(duration: 0.22), value: state.sidebarToggleActive)
    }

    /// Gone at once when a sync ends: the tab's name moves into its place, and a mark that faded there lay over it.
    private func syncMarkTransition(_ arrival: AnyTransition) -> AnyTransition {
        .asymmetric(insertion: arrival, removal: .identity)
    }

    // MARK: - Tab controls

    private var activeTabLabel: String {
        state.tabs.first(where: { $0.active })?.label ?? "Tabs"
    }

    /// What the pill shows, in words: VoiceOver reads its name, and then this.
    private var spokenTabs: String {
        let count = max(state.tabs.count, 1)
        let sync = !state.syncActive ? "" : state.syncTotal > 0 ? ", syncing \(state.syncCompleted) of \(state.syncTotal)" : ", syncing"
        return "\(activeTabLabel), \(count) \(count == 1 ? "tab" : "tabs")\(sync)"
    }

    /// A single pill that continuously morphs between the expanded state
    /// (full-width tab switcher + create button) and the collapsed state (a
    /// content-hugging "Tabs" chip). Keeping it one view tree — rather than
    /// swapping two separate pills — lets the parent's spring animation
    /// interpolate the capsule width, badge size, label and padding smoothly
    /// instead of cross-fading between two layouts.
    private var morphingBottomPill: some View {
        let collapsed = state.isBottomBarCollapsed
        let height = collapsed ? NativeChromeMetrics.floatingCollapsedControlHeight : NativeChromeMetrics.floatingControlHeight
        return HStack(spacing: 2) {
            Button(action: {
                if collapsed {
                    actions.onExpandTap()
                } else {
                    actions.onTabSwitcherWillPresent()
                    tabSwitcherPresented = true
                }
            }) {
                HStack(spacing: 9) {
                    tabCountBadge
                        .frame(width: collapsed ? 20 : 24, height: collapsed ? 18 : 20)

                    // Vault-sync heartbeat: a small accent arrow spins inside
                    // its progress circle beside the badge while the web side
                    // reports a sync in flight — visible in both the full bar
                    // and the minimized chip; the full bar adds the file count.
                    if state.syncActive {
                        SyncSpinIconView(
                            spinning: true,
                            size: collapsed ? 10 : 11,
                            tint: AnyShapeStyle(Color.accentColor),
                            progress: state.syncProgress
                        )
                        .frame(width: collapsed ? 18 : 20, height: collapsed ? 18 : 20)
                        .transition(syncMarkTransition(.scale(scale: 0.5).combined(with: .opacity)))

                        if !collapsed, state.syncTotal > 0 {
                            Text("\(state.syncCompleted)/\(state.syncTotal)")
                                .lineLimit(1)
                                .fixedSize()
                                .font(.system(size: 11, weight: .medium).monospacedDigit())
                                .foregroundStyle(.secondary)
                                .transition(syncMarkTransition(.opacity))
                        }
                    }

                    // Safari-style: the minimized chip keeps showing WHERE you
                    // are (active tab name), not a generic "Tabs" word.
                    Text(activeTabLabel)
                        .font(.system(size: collapsed ? 13 : 15, weight: .medium))
                        .foregroundStyle(.primary)
                        .lineLimit(1)
                        .frame(maxWidth: collapsed ? nil : .infinity, alignment: .leading)
                }
                .padding(.horizontal, collapsed ? 13 : 18)
                .frame(maxWidth: collapsed ? nil : .infinity, alignment: .leading)
                .frame(height: height)
                .fingerRoom(height: height)
            }
            .buttonStyle(.plain)
            .fingerRoomBack(height: height)
            .chromeName(collapsed ? "Expand tab controls" : "Tab switcher", systemImage: "square.on.square")
            .accessibilityValue(spokenTabs)

            if !collapsed {
                bottomBarIconButton(
                    systemName: "plus",
                    action: actions.onCreateTap,
                    accessibilityLabel: "Create note",
                    enabled: true
                )
                .transition(.scale(scale: 0.6).combined(with: .opacity))
            }
        }
        .padding(.horizontal, 6)
        .padding(.vertical, 6)
        .frame(maxWidth: collapsed ? nil : .infinity)
        .background {
            floatingChromeCapsule(solid: true)
        }
        .sheet(isPresented: $tabSwitcherPresented) {
            tabSwitcherSheet
        }
        .animation(.easeInOut(duration: 0.2), value: state.syncActive)
    }

    @ViewBuilder
    private var tabSwitcherSheet: some View {
        let content = NativeTabSwitcherSheetView(
            state: state,
            pictures: state.tabPictures,
            onSelectTab: { tabId in
                tabSwitcherPresented = false
                actions.onSelectTab(tabId)
            },
            onCloseTab: actions.onCloseTab,
            onCreateTap: {
                tabSwitcherPresented = false
                actions.onCreateTap()
            }
        )

        if #available(iOS 16.0, *) {
            content
                .presentationDetents([.medium, .large])
                .presentationDragIndicator(.visible)
        } else {
            content
        }
    }

    private func bottomBarIconButton(
        systemName: String,
        action: @escaping () -> Void,
        accessibilityLabel: String,
        enabled: Bool
    ) -> some View {
        Button(action: action) {
            Image(systemName: systemName)
                .font(.system(size: 18, weight: .medium))
                .foregroundStyle(enabled ? .primary : .secondary)
                .frame(width: NativeChromeMetrics.iconButtonSize, height: NativeChromeMetrics.floatingControlHeight)
                .fingerRoom(width: NativeChromeMetrics.iconButtonSize, height: NativeChromeMetrics.floatingControlHeight)
        }
        .buttonStyle(.plain)
        .fingerRoomBack(width: NativeChromeMetrics.iconButtonSize, height: NativeChromeMetrics.floatingControlHeight)
        .disabled(!enabled)
        .chromeName(accessibilityLabel, systemImage: systemName)
    }

    private var tabCountBadge: some View {
        ZStack {
            RoundedRectangle(cornerRadius: 6.5, style: .continuous)
                .fill(Color.primary.opacity(0.09))

            RoundedRectangle(cornerRadius: 6.5, style: .continuous)
                .stroke(Color.primary.opacity(0.18), lineWidth: 0.8)

            Text("\(max(state.tabs.count, 1))")
                .font(.system(size: 11, weight: .semibold))
                .foregroundStyle(.primary)
        }
    }
}
