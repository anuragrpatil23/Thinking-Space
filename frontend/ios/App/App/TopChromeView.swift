import SwiftUI
import UIKit

// MARK: - Top Chrome (adaptive status-bar scrim)

/// Instagram/Safari-style status-bar treatment: an always-on *progressive*
/// blur — strong right under the clock, feathering out toward the content —
/// keeps the status glyphs legible no matter what scrolls beneath, without
/// ever reading as an opaque bar. The veil is STATIC (decided 2026-07-19):
/// scroll no longer deepens the mask — the earlier scroll-linked "breathing"
/// read as the bar visibly changing mid-scroll, which felt like a glitch.
/// Dark mode is inherited from the root trait override in
/// RootShellViewController — no per-view color scheme handling here.
struct TopChromeView: View {
    @ObservedObject var state: TopChromeState
    @Environment(\.colorScheme) private var colorScheme
    /// "Reduce transparency": the page's colour is solid behind the clock, and ends there.
    @Environment(\.accessibilityReduceTransparency) private var isSolid

    /// iPad: this view covers the whole top-bar button zone, not just the
    /// status strip — which since 2026-08-02 means it renders as Safari's flat
    /// opaque toolbar (`padBar`) instead of a veil. The Files-app frosted
    /// version it replaced read as a misty smear behind the buttons.
    var coversPadBarZone: Bool = false

    /// Instagram model (iPhone): the veil is GLASS, not frost — content color
    /// bleeds through and the mask fades early. Same soft short mask at rest
    /// and while scrolling.
    private var maskStops: [Gradient.Stop] {
        if isSolid, state.topScrimColor != nil { return [.init(color: .black, location: 0.7), .init(color: .clear, location: 0.72)] }
        return [
            .init(color: .black, location: 0.0),
            .init(color: .black, location: 0.3),
            .init(color: .black.opacity(0.5), location: 0.6),
            .init(color: .clear, location: 1.0),
        ]
    }

    var body: some View {
        if coversPadBarZone {
            padBar
        } else {
            phoneVeil
        }
    }

    /// iPad = Safari's toolbar (decided 2026-08-02): still a blur, but a FLAT
    /// one — one uniform material across the whole bar, ending in a hard edge.
    /// The Files-app version it replaced was progressive (solid under the
    /// clock, feathering into the content), which read as a misty smear behind
    /// the buttons rather than a bar.
    ///
    /// Bare material plus the page's own colour (pageWash, approved 2026-12-22);
    /// otherwise NO tint of any kind. Four tints have now been tried and
    /// all four read worse than this: `regularMaterial` + a scheme tint (an
    /// opaque slab), an opaque card-colored web strip behind the bar (a fixed
    /// grey slab content vanished behind), and the web-reported page surface
    /// color underneath it — which was meant to stop the bar reading grey and
    /// instead regressed it (2026-08-02).
    ///
    /// The bar does read slightly grey and that is understood, not an
    /// oversight: `UIVisualEffectView` cannot sample a WKWebView (web content
    /// renders out-of-process, so the material has no backdrop to read and
    /// falls back to its flat base color). Bare material is the best-looking
    /// point available on the native side. The only way to get a bar that
    /// genuinely blurs the page is to paint it in the web layer with
    /// `backdrop-filter` — deliberately NOT taken (2026-08-02), since it splits
    /// the bar across two layers and adds a fourth place the bar height has to
    /// be kept in sync.
    ///
    /// The iPhone keeps the progressive veil below: there the bar is only the
    /// status strip, and a flat band would read as a reserved header the phone
    /// layout doesn't have.
    private var padBar: some View {
        ZStack {
            Rectangle()
                .fill(.ultraThinMaterial)
            pageWash
        }
    }

    /// The page's own colour over the material (approved 2026-12-22, see
    /// IOS-NATIVE-CHROME.md). The material has no web backdrop to read, so it
    /// is opaque in its own base grey, a light strip over a dark page; a
    /// colour laid UNDER it never shows. Over it, the strip lands on the page.
    @ViewBuilder private var pageWash: some View {
        if let color = state.topScrimColor {
            Rectangle().fill(color.opacity(isSolid ? 1 : 0.9))
        }
    }

    private var phoneVeil: some View {
        ZStack {
            // Solid, the material is a plain grey: over a picture that says no colour (Home) it is left out.
            if !isSolid || state.topScrimColor != nil {
                Rectangle()
                    .fill(.ultraThinMaterial)
            }
            pageWash

            // Whisper of tint to keep the status glyphs legible, mirrored per
            // scheme. Kept faint on purpose — the glass should refract the
            // content's own color, not paint over it.
            LinearGradient(
                stops: colorScheme == .dark
                    ? [
                        .init(color: .black.opacity(0.22), location: 0.0),
                        .init(color: .black.opacity(0.08), location: 0.6),
                        .init(color: .clear, location: 1.0),
                    ]
                    : [
                        .init(color: .white.opacity(0.16), location: 0.0),
                        .init(color: .white.opacity(0.06), location: 0.6),
                        .init(color: .clear, location: 1.0),
                    ],
                startPoint: .top,
                endPoint: .bottom
            )
        }
        .mask(
            LinearGradient(stops: maskStops, startPoint: .top, endPoint: .bottom)
        )
    }
}

/// The bar with the buttons: on the iPad a row that stays at the top (decided 2026-07-19: the phone's
/// floating dock read as a blown-up iPhone at 11 to 13 inches), on the iPhone a dock that collapses.
struct BottomChromeView: View {
    let state: TopChromeState
    let padLayout: Bool
    let actions: ChromeActions

    var body: some View {
        if padLayout {
            PadTopBarView(state: state, actions: actions)
        } else {
            PhoneBottomBarView(state: state, actions: actions)
        }
    }
}
