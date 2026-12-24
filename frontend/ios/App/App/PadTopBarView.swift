import SwiftUI
import UIKit

/// The iPad's bar: at the top, one row, with the tabs in a pill in its middle.
struct PadTopBarView: View {
    @ObservedObject var state: TopChromeState
    let actions: ChromeActions

    @State private var tabSwitcherPresented = false

    /// Persistent top bar, ONE row (Files-app model, decided 2026-07-19,
    /// replacing the two-row Safari segmented bar — a lone tab stretched into
    /// a full-width strip read as a broken title bar): hamburger/back on the
    /// left, a centered glass pill holding the sidebar toggle + tab segments
    /// (active segment gets the soft highlight and its ✕), action buttons on
    /// the right. No scroll-collapse on iPad — the bar simply stays.
    /// In a window too narrow for that row the pill stands between the buttons with the active
    /// tab alone, Refresh moves into the menu, and nothing lies over anything.
    var body: some View {
        ZStack {
            HStack(spacing: 8) {
                // Landscape iPad shows the React desktop nav rail — the
                // native drawer would be a second nav, so the hamburger
                // hides. The slot still appears as a back button when the
                // push stack allows it.
                if !state.isPadLandscape || state.canGoBack {
                    padDrawerButton
                }

                // Landscape = web desktop layout; the side-panel toggle
                // separates out of the pill into its own glass button at the
                // far left, mirroring Electron's SidebarChromeButtonBlock
                // position. Portrait keeps it inside the Files-style pill.
                if state.isPadLandscape && state.canToggleSidebar {
                    padGlassIconButton(
                        systemName: state.sidebarToggleActive
                            ? "rectangle.lefthalf.inset.filled.arrow.left"
                            : "sidebar.left",
                        action: actions.onSidebarToggleTap,
                        accessibilityLabel: state.sidebarToggleLabel
                    )
                    .animation(.easeInOut(duration: 0.22), value: state.sidebarToggleActive)
                }

                if state.isPadNarrow {
                    padFilesTabPill
                        .frame(maxWidth: .infinity)
                } else {
                    Spacer(minLength: 0)
                }

                if state.showSearch {
                    padGlassIconButton(
                        systemName: "magnifyingglass",
                        action: actions.onSearchTap,
                        accessibilityLabel: "Search"
                    )
                }

                if !state.isPadNarrow {
                    padRefreshButton
                }

                padOverflowMenu
            }
            .padding(.leading, state.padWindowControlsWidth)

            if !state.isPadNarrow {
                padFilesTabPill
                    .frame(maxWidth: NativeChromeMetrics.padTabPillMaxWidth)
            }
        }
        .padding(.horizontal, NativeChromeMetrics.outerHorizontalPadding)
        .padding(.top, 2)
        .animation(.easeInOut(duration: 0.22), value: state.isPadLandscape)
    }

    private var padDrawerButton: some View {
        Button(action: {
            if state.canGoBack {
                actions.onBackTap()
            } else {
                actions.onDrawerToggleTap()
            }
        }) {
            DrawerOrBackIconView(canGoBack: state.canGoBack)
                .font(.system(size: 17, weight: .medium))
                .foregroundStyle(state.drawerProgress > 0.01 ? Color.accentColor : .primary)
                .frame(width: NativeChromeMetrics.padCompactButtonSize, height: NativeChromeMetrics.padCompactButtonSize)
                .contentShape(Rectangle())
                .padPointer()
        }
        .buttonStyle(.plain)
        .chromeName(state.canGoBack ? "Back" : "Open navigation", systemImage: state.canGoBack ? "chevron.backward" : "line.3.horizontal")
        .background {
            floatingChromeCapsule()
        }
        .animation(.easeInOut(duration: 0.22), value: state.canGoBack)
    }

    // MARK: - Files-style tab pill

    /// One centered glass capsule, exactly the Files-app top-center pill:
    /// sidebar toggle on the leading edge (when the surface has a native
    /// side panel), then the tab segments hugging their content — the
    /// active one carries the soft highlight and its ✕ — and the tab
    /// controls (+ new, grid switcher) folded into the trailing edge like
    /// Safari's tab bar. The pill never stretches: a single "Home" tab is a
    /// small centered chip, not a full-width strip. The grid button opens
    /// the switcher as an anchored POPOVER, not the phone's modal sheet.
    private var padFilesTabPill: some View {
        HStack(spacing: 2) {
            if state.canToggleSidebar && !state.isPadLandscape {
                padPillIconButton(
                    systemName: state.sidebarToggleActive
                        ? "rectangle.lefthalf.inset.filled.arrow.left"
                        : "sidebar.left",
                    action: actions.onSidebarToggleTap,
                    accessibilityLabel: state.sidebarToggleLabel
                )
            }

            ForEach(state.isPadNarrow ? state.tabs.filter(\.active) : state.tabs, id: \.id) { tab in
                padPillTabSegment(tab)
            }

            padPillDivider

            if !state.isPadNarrow {
                padPillIconButton(
                    systemName: "plus",
                    action: actions.onCreateTap,
                    accessibilityLabel: "New tab"
                )
            }

            padPillIconButton(
                systemName: "square.grid.2x2",
                action: {
                    actions.onTabSwitcherWillPresent()
                    tabSwitcherPresented = true
                },
                accessibilityLabel: "Tab switcher"
            )
            .popover(isPresented: $tabSwitcherPresented, arrowEdge: .top) {
                padTabSwitcherPopover
            }
        }
        .padding(.horizontal, 5)
        .frame(height: NativeChromeMetrics.padCompactButtonSize)
        .background {
            floatingChromeCapsule()
        }
        .animation(.easeInOut(duration: 0.18), value: state.tabs)
        .animation(.easeInOut(duration: 0.22), value: state.sidebarToggleActive)
    }

    private var padPillDivider: some View {
        Rectangle()
            .fill(Color.primary.opacity(0.14))
            .frame(width: 0.5, height: 16)
            .padding(.horizontal, 3)
    }

    private func padPillIconButton(
        systemName: String,
        action: @escaping () -> Void,
        accessibilityLabel: String
    ) -> some View {
        Button(action: action) {
            Image(systemName: systemName)
                .font(.system(size: 17, weight: .medium))
                .foregroundStyle(.primary)
                .frame(width: 38, height: NativeChromeMetrics.padTabPillSegmentHeight)
                .contentShape(Rectangle())
                .padPointer()
        }
        .buttonStyle(.plain)
        .chromeName(accessibilityLabel, systemImage: systemName)
    }

    /// Compact anchored version of the tab grid: no title row, cards sized
    /// for a popover (the phone's full-sheet grid blew up into giant cards
    /// inside the iPad form sheet). Width follows the card count so two
    /// tabs make a small two-up popover, not a screen-wide modal.
    private var padTabSwitcherPopover: some View {
        let cardCount = state.tabs.count + 1  // + the New Tab card
        let columns = min(max(cardCount, 2), 3)
        let cardWidth: CGFloat = 168
        let spacing = NativeTabGridMetrics.gridSpacing
        let width = CGFloat(columns) * cardWidth + CGFloat(columns - 1) * spacing + 40
        let rows = Int(ceil(Double(cardCount) / Double(columns)))
        let cardHeight = cardWidth / NativeTabGridMetrics.cardAspectRatio + 30
        let height = CGFloat(min(rows, 2)) * (cardHeight + NativeTabGridMetrics.rowSpacing) + 24

        return NativeTabSwitcherSheetView(
            state: state,
            compact: true,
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
        .frame(width: width, height: height)
    }

    @ViewBuilder
    private func padPillTabSegment(_ tab: TopChromeTabItem) -> some View {
        let active = tab.active
        let closable = active && state.tabs.count > 1
        HStack(spacing: 5) {
            if closable {
                Button(action: { actions.onCloseTab(tab.id) }) {
                    Image(systemName: "xmark")
                        .font(.system(size: 10, weight: .semibold))
                        .foregroundStyle(.secondary)
                        .frame(width: 22, height: 22)
                        .contentShape(Circle())
                        .padPointer()
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Close \(tab.label)")
            }

            Text(tab.label)
                .font(.system(size: 15, weight: active ? .semibold : .regular))
                .foregroundStyle(active ? Color.primary : Color.primary.opacity(0.7))
                .lineLimit(1)
        }
        .padding(.horizontal, closable ? 10 : 14)
        .frame(height: NativeChromeMetrics.padTabPillSegmentHeight)
        .background {
            if active {
                Capsule().fill(padActiveSegmentFill)
            }
        }
        .contentShape(Capsule())
        .padPointer()
        .onTapGesture {
            if !active {
                actions.onSelectTab(tab.id)
            }
        }
    }

    @Environment(\.colorScheme) private var padColorScheme

    private var padActiveSegmentFill: Color {
        padColorScheme == .dark ? Color.white.opacity(0.14) : Color.black.opacity(0.07)
    }

    private var padOverflowMenu: some View {
        Menu {
            ChromeMenuItems(state: state, actions: actions, withSearch: false, withRefresh: state.isPadNarrow)
        } label: {
            ZStack(alignment: .topTrailing) {
                Image(systemName: "ellipsis")
                    .font(.system(size: 17, weight: .medium))
                    .foregroundStyle(.primary)
                    .frame(width: NativeChromeMetrics.padCompactButtonSize, height: NativeChromeMetrics.padCompactButtonSize)
                    .contentShape(Rectangle())
                    .padPointer()
                .padPointer()

                if state.toolsBadgeCount > 0 {
                    Text(formatBadgeCount(state.toolsBadgeCount))
                        .font(.system(size: 9, weight: .bold))
                        .foregroundStyle(.white)
                        .padding(.horizontal, 4)
                        .frame(minWidth: 15, minHeight: 15)
                        .background(Color.red)
                        .clipShape(Capsule())
                        .offset(x: 3, y: 0)
                }
            }
        }
        // Menus tint their label with the accent color regardless of the
        // label's own foregroundStyle — force the neutral primary.
        .buttonStyle(.plain)
        .tint(.primary)
        .background {
            floatingChromeCapsule()
        }
        .chromeName("More options", systemImage: "ellipsis")
    }

    /// Refresh + sync in one control: the arrow spins while a vault sync is
    /// in flight (state.syncActive from the web side), mirroring Electron's
    /// SyncRefreshButtonBlock. Tap still fires the plain UI refresh.
    private var padRefreshButton: some View {
        Button(action: actions.onRefreshTap) {
            HStack(spacing: 6) {
                SyncSpinIconView(
                    spinning: state.syncActive,
                    size: 17,
                    tint: state.syncActive
                        ? AnyShapeStyle(Color.accentColor)
                        : (state.canRefresh ? AnyShapeStyle(.primary) : AnyShapeStyle(.secondary))
                )
                .frame(width: 28, height: NativeChromeMetrics.padCompactButtonSize)

                if state.syncActive, state.syncTotal > 0 {
                    Text("\(state.syncCompleted)/\(state.syncTotal)")
                                .lineLimit(1)
                                .fixedSize()
                        .font(.system(size: 11, weight: .medium).monospacedDigit())
                        .foregroundStyle(.secondary)
                        .transition(.scale(scale: 0.8).combined(with: .opacity))
                }
            }
            .padding(.horizontal, state.syncActive && state.syncTotal > 0
                ? 10
                : (NativeChromeMetrics.padCompactButtonSize - 28) / 2)
            .contentShape(Rectangle())
            .padPointer()
        }
        .buttonStyle(.plain)
        .disabled(!state.canRefresh)
        .chromeName(state.syncActive ? "Syncing vault" : "Refresh workspace", systemImage: "arrow.clockwise")
        .background {
            floatingChromeCapsule()
        }
        // Progress traces the BUTTON BORDER (matching Electron's pill): a
        // determinate arc when file totals are known, a marching dash while
        // indeterminate.
        .overlay {
            if state.syncActive {
                SyncCapsuleProgressView(progress: state.syncProgress)
                    .transition(.opacity)
            }
        }
        .animation(.easeInOut(duration: 0.2), value: state.syncActive)
        .animation(.easeInOut(duration: 0.2), value: state.syncTotal > 0)
    }

    /// Safari-sized glass button — no outer padding halo; the glass capsule
    /// IS the hit target, at `padCompactButtonSize` (see its note for why
    /// that number has moved twice).
    private func padGlassIconButton(
        systemName: String,
        action: @escaping () -> Void,
        accessibilityLabel: String,
        enabled: Bool = true
    ) -> some View {
        Button(action: action) {
            Image(systemName: systemName)
                .font(.system(size: 17, weight: .medium))
                .foregroundStyle(enabled ? .primary : .secondary)
                .frame(width: NativeChromeMetrics.padCompactButtonSize, height: NativeChromeMetrics.padCompactButtonSize)
                .contentShape(Rectangle())
                .padPointer()
        }
        .buttonStyle(.plain)
        .disabled(!enabled)
        .chromeName(accessibilityLabel, systemImage: systemName)
        .background {
            floatingChromeCapsule()
        }
    }
}

private extension View {
    /// The trackpad's pointer becomes the shape of the button it is on, as in Apple's own bars.
    func padPointer() -> some View {
        contentShape(.hoverEffect, Capsule()).hoverEffect(.highlight)
    }
}
