import SwiftUI
import UIKit

// MARK: - Tab Switcher Sheet (Safari-style card grid)

enum NativeTabGridMetrics {
    static let cardCornerRadius: CGFloat = 18
    static let cardAspectRatio: CGFloat = 0.74
    static let gridSpacing: CGFloat = 14
    static let rowSpacing: CGFloat = 20
    static let activeRingWidth: CGFloat = 2.5
    /// As wide as a card gets on any device, in points.
    static let pictureWidth: CGFloat = 170
}

private func nativeTabCardShape() -> RoundedRectangle {
    RoundedRectangle(cornerRadius: NativeTabGridMetrics.cardCornerRadius, style: .continuous)
}

/// One tab card: a small picture of its page (or its icon until there is one), accent ring on the active tab, floating ✕, label beneath.
private struct NativeTabCardView: View {
    let tab: TopChromeTabItem
    let picture: TabPictures.Picture?
    let showClose: Bool
    let onSelect: () -> Void
    let onClose: () -> Void

    @Environment(\.colorSchemeContrast) private var contrast

    private var icon: RailIcon { RailState.icon(ofPlace: tab.place) }

    var body: some View {
        VStack(spacing: 8) {
            ZStack(alignment: .topTrailing) {
                Button(action: onSelect) {
                    Color.clear
                        .aspectRatio(NativeTabGridMetrics.cardAspectRatio, contentMode: .fit)
                        // From the page's top, at its full width: the heading is what one knows a page by.
                        .overlay(alignment: .top) {
                            if let picture {
                                Image(uiImage: picture.image)
                                    .resizable()
                                    .scaledToFit()
                            } else {
                                iconCard
                            }
                        }
                        .background(picture?.ground ?? .clear)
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

            HStack(spacing: 5) {
                RailIconView(icon: icon, tint: tab.active ? .primary : .secondary, scale: 0.68)
                Text(tab.label)
                    .font(.system(size: 13, weight: tab.active ? .semibold : .medium))
                    .foregroundStyle(tab.active ? Color.primary : Color.secondary)
                    .lineLimit(1)
            }
                .padding(.horizontal, 4)
                .accessibilityHidden(true) // the card's own name
        }
    }

    /// No picture (yet), or only one in another look: the page's own icon.
    private var iconCard: some View {
        ZStack {
            Rectangle().fill(.ultraThinMaterial)
            RailIconView(icon: icon, tint: .secondary, scale: 1.8)
        }
    }
}

struct NativeTabSwitcherSheetView: View {
    @Environment(\.dismiss) private var dismiss
    @ObservedObject var state: TopChromeState
    @ObservedObject var pictures: TabPictures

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
                            picture: pictures.shown[tab.id],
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
        .onAppear { pictures.cardsOpened(tabs: state.tabs, look: state.pageLook) }
        .onDisappear { pictures.cardsClosed() }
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
