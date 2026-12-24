import SwiftUI
import UIKit

// MARK: - Tab Switcher Sheet (Safari-style card grid)

enum NativeTabGridMetrics {
    static let cardCornerRadius: CGFloat = 18
    static let cardAspectRatio: CGFloat = 0.74
    static let gridSpacing: CGFloat = 14
    static let rowSpacing: CGFloat = 20
    static let activeRingWidth: CGFloat = 2.5
}

private func nativeTabCardShape() -> RoundedRectangle {
    RoundedRectangle(cornerRadius: NativeTabGridMetrics.cardCornerRadius, style: .continuous)
}

/// One tab card: live snapshot (or a monogram placeholder until the tab has
/// been visited), accent ring on the active tab, floating ✕, label beneath.
private struct NativeTabCardView: View {
    let tab: TopChromeTabItem
    let snapshot: UIImage?
    let showClose: Bool
    let onSelect: () -> Void
    let onClose: () -> Void

    @Environment(\.colorSchemeContrast) private var contrast

    var body: some View {
        VStack(spacing: 8) {
            ZStack(alignment: .topTrailing) {
                Button(action: onSelect) {
                    Color.clear
                        .aspectRatio(NativeTabGridMetrics.cardAspectRatio, contentMode: .fit)
                        .overlay {
                            if let snapshot {
                                Image(uiImage: snapshot)
                                    .resizable()
                                    .scaledToFill()
                            } else {
                                monogramPlaceholder
                            }
                        }
                        .clipShape(nativeTabCardShape())
                        .contentShape(nativeTabCardShape())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(tab.label)
                .accessibilityAddTraits(tab.active ? .isSelected : [])

                if showClose {
                    Button(action: onClose) {
                        Image(systemName: "xmark")
                            .font(.system(size: 11, weight: .bold))
                            .foregroundStyle(.primary.opacity(0.85))
                            .frame(width: 26, height: 26)
                            .background(.thinMaterial, in: Circle())
                            .overlay {
                                Circle().stroke(Color.white.opacity(0.18), lineWidth: 0.6)
                            }
                            // A finger's room around the small mark, which stays where it was.
                            .frame(width: 44, height: 44)
                            .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Close \(tab.label)")
                    .padding(-2)
                }
            }
            .overlay {
                nativeTabCardShape()
                    .stroke(
                        tab.active ? Color.accentColor : Color.primary.opacity(contrast == .increased ? 0.6 : 0.12),
                        lineWidth: tab.active ? NativeTabGridMetrics.activeRingWidth : 1
                    )
            }
            .shadow(color: Color.black.opacity(0.18), radius: 12, x: 0, y: 6)

            Text(tab.label)
                .font(.system(size: 13, weight: tab.active ? .semibold : .medium))
                .foregroundStyle(tab.active ? Color.primary : Color.secondary)
                .lineLimit(1)
                .padding(.horizontal, 4)
                .accessibilityHidden(true) // the card's own name
        }
    }

    /// Un-visited tabs have no snapshot yet — show a soft glass card with the
    /// tab's initial instead of a generic icon, so cards stay tellable apart.
    private var monogramPlaceholder: some View {
        ZStack {
            Rectangle().fill(.ultraThinMaterial)
            LinearGradient(
                colors: [Color.white.opacity(0.10), Color.white.opacity(0.02)],
                startPoint: .topLeading,
                endPoint: .bottomTrailing
            )
            Text(String(tab.label.prefix(1)).uppercased())
                .font(.system(size: 42, weight: .semibold, design: .rounded))
                .foregroundStyle(Color.primary.opacity(0.22))
        }
    }
}

struct NativeTabSwitcherSheetView: View {
    @Environment(\.dismiss) private var dismiss
    @ObservedObject var state: TopChromeState

    /// Popover mode (iPad pill): no title row, cards at a fixed compact
    /// size — the host sizes the popover frame to the card count. The
    /// phone keeps the full sheet with the Tabs/Done header.
    var compact: Bool = false

    let onSelectTab: (String) -> Void
    let onCloseTab: (String) -> Void
    let onCreateTap: () -> Void

    private var columns: [GridItem] {
        if compact {
            return [GridItem(.adaptive(minimum: 150, maximum: 200), spacing: NativeTabGridMetrics.gridSpacing)]
        }
        return [
            GridItem(.flexible(), spacing: NativeTabGridMetrics.gridSpacing),
            GridItem(.flexible(), spacing: NativeTabGridMetrics.gridSpacing),
        ]
    }

    var body: some View {
        VStack(spacing: 0) {
            if !compact {
                HStack {
                    Text("Tabs")
                        .font(.system(size: 26, weight: .bold))
                        .foregroundStyle(.primary)
                        .accessibilityAddTraits(.isHeader)

                    Spacer()

                    Button { dismiss() } label: {
                        Text("Done").padding(12).contentShape(Rectangle())
                    }
                    .font(.system(size: 16, weight: .semibold))
                    .buttonStyle(.plain)
                    .foregroundStyle(Color.accentColor)
                    .padding(-12)
                }
                .padding(.horizontal, 20)
                .padding(.top, 22)
                .padding(.bottom, 10)
            }

            ScrollView {
                LazyVGrid(columns: columns, spacing: NativeTabGridMetrics.rowSpacing) {
                    ForEach(state.tabs) { tab in
                        NativeTabCardView(
                            tab: tab,
                            snapshot: state.tabSnapshots[tab.id],
                            showClose: state.tabs.count > 1,
                            onSelect: { onSelectTab(tab.id) },
                            onClose: { onCloseTab(tab.id) }
                        )
                        .transition(.scale(scale: 0.85).combined(with: .opacity))
                    }

                    newTabCard
                }
                .padding(.horizontal, 20)
                .padding(.top, compact ? 16 : 8)
                .padding(.bottom, compact ? 16 : 28)
                .animation(.spring(response: 0.34, dampingFraction: 0.86), value: state.tabs)
            }
        }
    }

    private var newTabCard: some View {
        VStack(spacing: 8) {
            Button(action: onCreateTap) {
                Color.clear
                    .aspectRatio(NativeTabGridMetrics.cardAspectRatio, contentMode: .fit)
                    .overlay {
                        Image(systemName: "plus")
                            .font(.system(size: 26, weight: .medium))
                            .foregroundStyle(Color.primary.opacity(0.55))
                    }
                    .background {
                        nativeTabCardShape()
                            .fill(Color.primary.opacity(0.045))
                    }
                    .overlay {
                        nativeTabCardShape()
                            .strokeBorder(
                                Color.primary.opacity(0.22),
                                style: StrokeStyle(lineWidth: 1.2, dash: [6, 5])
                            )
                    }
                    .contentShape(nativeTabCardShape())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("New tab")

            Text("New Tab")
                .font(.system(size: 13, weight: .medium))
                .foregroundStyle(Color.secondary)
                .accessibilityHidden(true)
        }
    }
}
