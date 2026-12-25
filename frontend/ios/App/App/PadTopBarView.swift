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
    /// tab alone, a sync shows no count, and nothing lies over anything.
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

                padRefreshButton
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
                padCreateButton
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

    /// A new note, as on the iPhone (Anurag, 2026-12-25). Held, it offers a new tab, which is also the last of the tab cards.
    private var padCreateButton: some View {
        Menu {
            Button(action: actions.onNewTabTap) { Label("New tab", systemImage: "plus.square.on.square") }
        } label: {
            padPillIcon("plus")
        } primaryAction: {
            actions.onCreateTap()
        }
        .buttonStyle(.plain)
        .fingerRoomBack(height: NativeChromeMetrics.padTabPillSegmentHeight)
        .chromeName("Create note", systemImage: "plus")
        .accessibilityAction(named: "New tab", actions.onNewTabTap)
    }

    private func padPillIcon(_ systemName: String) -> some View {
        Image(systemName: systemName)
            .font(.system(size: 17, weight: .medium))
            .foregroundStyle(Color.primary)
            .frame(width: 38, height: NativeChromeMetrics.padTabPillSegmentHeight)
            .padPointer()
            .fingerRoom(height: NativeChromeMetrics.padTabPillSegmentHeight)
    }

    private func padPillIconButton(
        systemName: String,
        action: @escaping () -> Void,
        accessibilityLabel: String
    ) -> some View {
        Button(action: action) { padPillIcon(systemName) }
        .buttonStyle(.plain)
        .fingerRoomBack(height: NativeChromeMetrics.padTabPillSegmentHeight)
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
            pictures: state.tabPictures,
            compact: true,
            onSelectTab: { tabId in
                tabSwitcherPresented = false
                actions.onSelectTab(tabId)
            },
            onCloseTab: actions.onCloseTab,
            onCreateTap: {
                tabSwitcherPresented = false
                actions.onNewTabTap()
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
                        .padPointer()
                        .fingerRoom(width: 22, height: 22)
                }
                .buttonStyle(.plain)
                .fingerRoomBack(width: 22, height: 22)
                .accessibilityLabel("Close \(tab.label)")
            }

            Text(tab.label)
                .font(.system(size: 15, weight: active ? .semibold : .regular))
                .foregroundStyle(active || padContrast == .increased ? Color.primary : Color.primary.opacity(0.7))
                .lineLimit(1)
                .accessibilityAddTraits(active ? [.isButton, .isSelected] : .isButton)
                .accessibilityAction { if !active { actions.onSelectTab(tab.id) } }
                .accessibilityShowsLargeContentViewer()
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
        .fingerRoom(height: NativeChromeMetrics.padTabPillSegmentHeight)
        .onTapGesture {
            if !active {
                actions.onSelectTab(tab.id)
            }
        }
        .fingerRoomBack(height: NativeChromeMetrics.padTabPillSegmentHeight)
    }

    @Environment(\.colorScheme) private var padColorScheme
    @Environment(\.colorSchemeContrast) private var padContrast

    private var padActiveSegmentFill: Color {
        if padContrast == .increased { return Color.primary.opacity(0.25) }
        return padColorScheme == .dark ? Color.white.opacity(0.14) : Color.black.opacity(0.07)
    }

    /// A narrow window has no room for the count.
    private var showsSyncCount: Bool { state.syncActive && state.syncTotal > 0 && !state.isPadNarrow }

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

                if showsSyncCount {
                    Text("\(state.syncCompleted)/\(state.syncTotal)")
                                .lineLimit(1)
                                .fixedSize()
                        .font(.system(size: 11, weight: .medium).monospacedDigit())
                        .foregroundStyle(.secondary)
                        .transition(.scale(scale: 0.8).combined(with: .opacity))
                }
            }
            .padding(.horizontal, showsSyncCount
                ? 10
                : (NativeChromeMetrics.padCompactButtonSize - 28) / 2)
            .contentShape(Rectangle())
            .padPointer()
        }
        .buttonStyle(.plain)
        .disabled(!state.canRefresh)
        .chromeName(state.syncActive ? "Syncing vault" : "Refresh workspace", systemImage: "arrow.clockwise")
        .accessibilityValue(state.syncActive && state.syncTotal > 0 ? "\(state.syncCompleted) of \(state.syncTotal)" : "")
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
        .animation(.easeInOut(duration: 0.2), value: showsSyncCount)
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
