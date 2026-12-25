// What the iPhone's and the iPad's bars are both made of: sizes, the glass, the sync arrow, and what a tap does.
import SwiftUI
import UIKit

/// Total height of the iPad top chrome below the status bar (a single
/// toolbar row: buttons + centered Files-style tab pill). Shared with
/// RootShellViewController (container constraint) and PhoneShellView (veil
/// depth) — keep the three in sync with the web's `.ltm-app-main` clearance
/// rule in index.css (64px).
///
/// 64 = the 44pt buttons plus 10pt of air above and below. At 54 the buttons
/// nearly filled the bar and it read as unrefined (2026-08-02).
let nativeChromePadBarHeight: CGFloat = 64
/// Below this the iPad bar's row no longer fits a window (no iPad's full screen is this narrow).
let nativeChromePadNarrowWidth: CGFloat = 640

enum NativeChromeMetrics {
    static let outerHorizontalPadding: CGFloat = 16
    /// 44pt — Safari's iPad toolbar button, and the HIG minimum tap target.
    /// History: 52 read as "huge" (2026-07-19), the 38 that replaced it read
    /// as undersized next to Safari (2026-08-02). 44 is the size Apple's own
    /// bar uses; do not drift below it again.
    static let padCompactButtonSize: CGFloat = 44
    static let padTabPillSegmentHeight: CGFloat = 34
    static let padTabPillMaxWidth: CGFloat = 520
    static let bottomChromeBottomPadding: CGFloat = 0
    static let floatingControlHeight: CGFloat = 40
    static let floatingCollapsedControlHeight: CGFloat = 34
    static let groupedControlHeight: CGFloat = 42
    static let groupedCollapsedControlHeight: CGFloat = 36
    static let iconButtonSize: CGFloat = 40
    static let collapsedIconButtonSize: CGFloat = 34
    static let floatingCornerRadius: CGFloat = 21
    static let smallCornerRadius: CGFloat = 15
    static let fixedTabSwitcherWidth: CGFloat = 204
}

/// Key-window safe-area top. GeometryReader proxies inside `.ignoresSafeArea()`
/// subtrees report 0 insets, so the phone shell's status-bar scrim resolves
/// the real inset from the window instead.
func resolvedKeyWindowSafeAreaTopInset() -> CGFloat {
    UIApplication.shared.connectedScenes
        .compactMap { $0 as? UIWindowScene }
        .flatMap(\.windows)
        .filter(\.isKeyWindow)
        .map(\.safeAreaInsets.top)
        .max() ?? 0
}

/// Liquid-glass capsule for the floating chrome controls. On iOS 26+ this is
/// the REAL system Liquid Glass (`glassEffect`) with actual lensing and
/// automatic light/dark adaptation. Older OSes get the hand-built
/// approximation: blur base, top specular highlight, and a gradient rim that
/// catches light at the top and dissolves at the bottom.
struct FloatingGlassCapsuleView: View {
    /// The iPhone's dock: nothing of the page shows through it, as "Reduce transparency" draws it.
    var solid = false

    @Environment(\.colorScheme) private var colorScheme
    @Environment(\.colorSchemeContrast) private var contrast

    // "Reduce transparency" and "Increase contrast": the system's glass and its materials answer them
    // by themselves; only the hand-drawn rim does not.
    var body: some View {
        if #available(iOS 26.0, *) {
            Color.clear
                .glassEffect(.regular.interactive(), in: Capsule())
                .overlay { if solid { Capsule().fill(solidFill).padding(1).allowsHitTesting(false) } }
        } else {
            legacyGlassCapsule
        }
    }

    /// The colours "Reduce transparency" gives the glass. Over it, so that only its rim and its shadow are seen: under it, it came out lighter.
    private var solidFill: Color { Color(white: colorScheme == .dark ? 0.08 : 1) }

    @ViewBuilder
    private var legacyGlassCapsule: some View {
        let dark = colorScheme == .dark
        Capsule()
            .fill(solid ? AnyShapeStyle(solidFill) : AnyShapeStyle(.ultraThinMaterial))
            .overlay {
                // Top specular sheen — the "liquid" part of the glass.
                Capsule()
                    .fill(
                        LinearGradient(
                            stops: [
                                .init(color: .white.opacity(dark ? 0.10 : 0.32), location: 0.0),
                                .init(color: .clear, location: 0.55),
                            ],
                            startPoint: .top,
                            endPoint: .bottom
                        )
                    )
                    .allowsHitTesting(false)
            }
            .overlay {
                // Gradient rim: bright where light hits, fading out below.
                Capsule()
                    .stroke(
                        LinearGradient(
                            colors: [
                                .white.opacity(dark ? 0.26 : 0.7),
                                .white.opacity(dark ? 0.05 : 0.3),
                            ],
                            startPoint: .top,
                            endPoint: .bottom
                        ),
                        lineWidth: 0.75
                    )
                    .allowsHitTesting(false)
            }
            .overlay {
                if contrast == .increased { Capsule().stroke(Color.primary.opacity(0.6), lineWidth: 1).allowsHitTesting(false) }
            }
            .shadow(color: Color.black.opacity(dark ? 0.4 : 0.09), radius: 18, x: 0, y: 8)
    }
}

func floatingChromeCapsule(solid: Bool = false) -> some View {
    FloatingGlassCapsuleView(solid: solid)
}

// NOTE (2026-07-19): do NOT put `glassEffect` shapes inside a ScrollView
// (ghost backdrop copies at unscrolled positions) and do NOT wrap this bar
// in a GlassEffectContainer (washed every button into a translucent ghost).
// The Safari-style segmented tab bar avoids both by being flat translucency.

/// What the bars ask of the shell.
struct ChromeActions {
    let onDrawerToggleTap: () -> Void
    let onSidebarToggleTap: () -> Void
    let onBackTap: () -> Void
    let onSearchTap: () -> Void
    let onCreateTap: () -> Void
    let onNewTabTap: () -> Void
    let onExpandTap: () -> Void
    let onTabSwitcherWillPresent: () -> Void
    let onSelectTab: (String) -> Void
    let onCloseTab: (String) -> Void
    let onRefreshTap: () -> Void
}

/// The hamburger, or the way back once a page was gone into: one place in the bar does both.
struct DrawerOrBackIconView: View {
    let canGoBack: Bool

    var body: some View {
        let symbolName = canGoBack ? "chevron.backward" : "line.3.horizontal"
        let img = Image(systemName: symbolName)
        if #available(iOS 17.0, *) {
            // SF Symbol replace transition for the slick morph on modern iOS.
            img.contentTransition(.symbolEffect(.replace))
        } else {
            // Plain fade transition on older OS — the .animation modifier on
            // the parent button picks this up.
            img
        }
    }
}

// MARK: - Sync spin icon

/// The refresh arrow that doubles as the vault-sync indicator. While
/// `spinning` it rotates continuously inside a small accent progress
/// circle — a determinate arc when `progress` is known, a sweeping arc
/// otherwise. When the sync ends it settles without snapping (the
/// repeatForever animation is replaced by a short ease-out back to rest).
struct SyncSpinIconView: View {
    let spinning: Bool
    let size: CGFloat
    let tint: AnyShapeStyle
    /// 0..1 while a determinate sync runs; nil = indeterminate sweep.
    var progress: Double? = nil

    @State private var angle: Double = 0
    @State private var orbitAngle: Double = 0

    private var ringDiameter: CGFloat { size + 8 }

    var body: some View {
        ZStack {
            if spinning {
                Circle()
                    .trim(from: 0, to: progress.map { max(0.02, $0) } ?? 0.3)
                    .stroke(Color.accentColor.opacity(0.9), style: StrokeStyle(lineWidth: 1.25, lineCap: .round))
                    .frame(width: ringDiameter, height: ringDiameter)
                    .rotationEffect(.degrees(progress == nil ? orbitAngle : -90))
                    .animation(.easeOut(duration: 0.25), value: progress)
                    .transition(.opacity)
            }

            Image(systemName: "arrow.clockwise")
                .font(.system(size: size, weight: .medium))
                .foregroundStyle(tint)
                .rotationEffect(.degrees(angle))
        }
        .onAppear {
            if spinning { startSpin() }
        }
        .onChange(of: spinning) { isSpinning in
            if isSpinning {
                startSpin()
            } else {
                withAnimation(.easeOut(duration: 0.3)) {
                    angle = 0
                }
            }
        }
    }

    private func startSpin() {
        angle = 0
        orbitAngle = -90
        withAnimation(.linear(duration: 0.9).repeatForever(autoreverses: false)) {
            angle = 360
        }
        withAnimation(.linear(duration: 1.1).repeatForever(autoreverses: false)) {
            orbitAngle = 270
        }
    }
}

/// Accent progress stroke tracing a button's capsule border — determinate
/// arc when `progress` is known, a marching dash segment while nil. Mirrors
/// Electron's SyncRefreshButtonBlock border ring.
struct SyncCapsuleProgressView: View {
    /// 0..1 while a determinate sync runs; nil = indeterminate march.
    let progress: Double?

    @State private var dashPhase: CGFloat = 0

    var body: some View {
        GeometryReader { geo in
            let w = geo.size.width
            let h = geo.size.height
            let perimeter = 2 * max(0, w - h) + .pi * h

            if let progress {
                Capsule()
                    .trim(from: 0, to: max(0.02, progress))
                    .stroke(
                        Color.accentColor.opacity(0.9),
                        style: StrokeStyle(lineWidth: 1.25, lineCap: .round)
                    )
                    .animation(.easeOut(duration: 0.25), value: progress)
            } else {
                Capsule()
                    .stroke(
                        Color.accentColor.opacity(0.9),
                        style: StrokeStyle(
                            lineWidth: 1.25,
                            lineCap: .round,
                            dash: [perimeter * 0.26, perimeter * 0.74],
                            dashPhase: dashPhase
                        )
                    )
                    .onAppear {
                        dashPhase = 0
                        withAnimation(.linear(duration: 1.2).repeatForever(autoreverses: false)) {
                            dashPhase = -perimeter
                        }
                    }
            }
        }
        .allowsHitTesting(false)
    }
}

extension View {
    /// A finger's 44 points around a control drawn smaller. On the button's label; `fingerRoomBack` on the button
    /// gives the same back outside, so that nothing drawn moves.
    func fingerRoom(width: CGFloat? = nil, height: CGFloat) -> some View {
        padding(.horizontal, width.map { max(0, (44 - $0) / 2) } ?? 0)
            .padding(.vertical, max(0, (44 - height) / 2))
            .contentShape(Rectangle())
    }

    func fingerRoomBack(width: CGFloat? = nil, height: CGFloat) -> some View {
        padding(.horizontal, width.map { -max(0, (44 - $0) / 2) } ?? 0)
            .padding(.vertical, -max(0, (44 - height) / 2))
    }

    /// The bars keep their size whatever text size is set. Held, a button says its name large in the
    /// middle of the screen instead, as the system's own bars do (only at the accessibility sizes).
    func chromeName(_ name: String, systemImage: String) -> some View {
        accessibilityLabel(name).accessibilityShowsLargeContentViewer { Label(name, systemImage: systemImage) }
    }
}
