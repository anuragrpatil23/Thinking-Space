import SwiftUI

/// Source of an icon:
///   - `system`:   an SF Symbol, rendered as a monochrome glyph.
///   - `asset`:    a full-color image rendered app-icon style (rounded corners,
///                 full bleed) — used for the colorful tree-of-life Home mark.
///   - `template`: a monochrome vector asset (the real lucide/phosphor glyphs
///                 bundled from the web nav) rendered as a tintable template so
///                 the drawer is pixel-identical to the Electron rail.
///   - `text`:     a personal tab's short text glyph (e.g. "f9"), as Electron's
///                 TextNavIcon draws it.
///   - `drawn`:    a personal tab's own icon, drawn once by the web side and
///                 sent as a PNG; one colour on clear, tinted like a template.
enum RailIcon: Equatable {
    case system(String)
    case asset(String)
    case template(String)
    case text(String)
    case drawn(Data)
}

/// `id` is the canonical route path — same value the React side sends as
/// `navItemId` (see frontend/src/App.tsx handleNativeTopDrawerNavItemTap).
struct RailTab: Identifiable, Equatable {
    let id: String
    let title: String
    let icon: RailIcon
    /// Additional pathnames that should also light up this tab as selected.
    /// Mirrors `activePaths` on the matching nav item in frontend/src/App.tsx.
    let activePaths: [String]
}

/// One of the person's own tabs, as React describes it
/// (`NativePersonalTabBridgeItem` in topChromeNativeBridgeBlock.ts).
struct PersonalRailTab: Decodable, Equatable {
    let id: String
    let label: String
    let iconText: String?
    let iconPng: String?
    let front: Bool

    /// nil when the text is not such a list; rows that are not a personal
    /// tab's address are left out.
    static func list(from json: String) -> [PersonalRailTab]? {
        guard let rows = try? JSONDecoder().decode([PersonalRailTab].self, from: Data(json.utf8)) else { return nil }
        return rows.filter { $0.id.hasPrefix("/tab/") && !$0.label.isEmpty }
    }

    var railTab: RailTab {
        let icon: RailIcon
        if let iconText, !iconText.isEmpty {
            icon = .text(iconText)
        } else if let iconPng, let data = Data(base64Encoded: iconPng) {
            icon = .drawn(data)
        } else {
            icon = .system("square.dashed")
        }
        return RailTab(id: id, title: label, icon: icon, activePaths: [])
    }
}

final class RailState: ObservableObject {
    @Published var tabs: [RailTab] = RailState.visibleTabs(
        optionalIds: RailState.storedOptionalIds(),
        personal: RailState.storedPersonalTabs()
    )
    @Published var selectedId: String = "/"

    private var availableOptionalIds: Set<String> = RailState.storedOptionalIds()
    private var personalTabs: [PersonalRailTab] = RailState.storedPersonalTabs()

    /// Tabs that exist only when the web build carries the owner's private
    /// folder: Reading (hiddenSurfacesBlock.ts).
    /// React reports which ones it has through TopChrome.setState
    /// (`optionalNavItemIds`); until it does, the last reported answer is used
    /// so the rows do not pop in on every launch.
    static let optionalTabIds: Set<String> = ["/reading"]
    private static let optionalIdsDefaultsKey = "rail.optionalNavItemIds"
    private static let personalTabsDefaultsKey = "rail.personalTabs"

    private static func storedOptionalIds() -> Set<String> {
        Set(UserDefaults.standard.stringArray(forKey: optionalIdsDefaultsKey) ?? [])
            .intersection(optionalTabIds)
    }

    private static func storedPersonalTabs() -> [PersonalRailTab] {
        UserDefaults.standard.string(forKey: personalTabsDefaultsKey).flatMap(PersonalRailTab.list(from:)) ?? []
    }

    /// The app's own tabs this build has, with the personal tabs in the places
    /// PRIMARY_NAV_ITEMS gives them: the `front` ones after New Note, the rest
    /// before the graph.
    private static func visibleTabs(optionalIds: Set<String>, personal: [PersonalRailTab]) -> [RailTab] {
        var tabs: [RailTab] = []
        for tab in defaultTabs where !optionalTabIds.contains(tab.id) || optionalIds.contains(tab.id) {
            if tab.id == "/vault-graph" { tabs += personal.filter { !$0.front }.map(\.railTab) }
            tabs.append(tab)
            if tab.id == "/new-thought" { tabs += personal.filter(\.front).map(\.railTab) }
        }
        return tabs
    }

    private func rebuildTabs() {
        tabs = RailState.visibleTabs(optionalIds: availableOptionalIds, personal: personalTabs)
    }

    /// Show exactly the optional tabs React says this build has.
    func setAvailableOptionalTabs(_ ids: [String]) {
        let next = Set(ids).intersection(RailState.optionalTabIds)
        guard next != availableOptionalIds else { return }
        availableOptionalIds = next
        UserDefaults.standard.set(Array(next).sorted(), forKey: RailState.optionalIdsDefaultsKey)
        rebuildTabs()
    }

    /// Show exactly the personal tabs React says this build has. The list is
    /// kept, so the next launch draws them before the web side is up.
    func setPersonalTabs(json: String) {
        guard let next = PersonalRailTab.list(from: json), next != personalTabs else { return }
        personalTabs = next
        UserDefaults.standard.set(json, forKey: RailState.personalTabsDefaultsKey)
        rebuildTabs()
    }

    /// MANUAL SYNC REQUIRED: this list is hardcoded and must be kept in sync by
    /// hand with the React nav source of truth — `PRIMARY_NAV_ITEMS` and
    /// `VAULT_GRAPH_NAV_ITEM` in appShellPartsBlock.ts. (An earlier try at sending
    /// the whole rail from React had ordering and timing problems, so the app's
    /// own rows stay static here. The person's own tabs cannot be known here:
    /// they come from React and are kept between launches, setPersonalTabs.)
    ///
    /// Keep order AND icons matched to the React nav. The glyphs below are the
    /// EXACT lucide/phosphor icons the Electron rail uses, bundled as template
    /// vector assets (see Assets.xcassets/Rail*Icon.imageset) so the two shells
    /// render identical marks. Source of truth: PRIMARY_NAV_ITEMS in App.tsx.
    ///   Home             RailHomeIcon      (tree-of-life, full color)
    ///   Thinking Space   RailExplorerIcon  ↔ lucide Compass
    ///   New Note         RailNewNoteIcon   ↔ NewNoteNavIcon (rounded SquarePen)
    ///   personal tabs    their own text or drawn icon (order below 0 here,
    ///                    the others before the graph)
    ///   Reading          RailTextbooksIcon ↔ lucide LibraryBig   (optional; AI Textbooks is a view inside it, at /textbooks)
    static let defaultTabs: [RailTab] = [
        RailTab(id: "/",                   title: "Home",               icon: .asset("RailHomeIcon"),                  activePaths: []),
        RailTab(id: "/thinking-space",     title: "Thinking Space",      icon: .template("RailExplorerIcon"),      activePaths: []),
        RailTab(id: "/new-thought",        title: "New note",           icon: .template("RailNewNoteIcon"),            activePaths: []),
        RailTab(id: "/reading",            title: "Reading",            icon: .template("RailTextbooksIcon"),          activePaths: ["/textbooks"]),
        // Vault Graph is a primary rail destination on Electron
        // (VAULT_GRAPH_NAV_ITEM, under the tabs). RailGraphIcon is
        // the same lucide Waypoints glyph the Electron rail renders.
        RailTab(id: "/vault-graph",        title: "Thinking Space Graph", icon: .template("RailGraphIcon"),              activePaths: []),
        // Settings is a fixed anchor on the Electron rail (not part of
        // PRIMARY_NAV_ITEMS), but the phone needs it reachable from the main
        // drawer — the top pull-down menu was its only entry point before.
        RailTab(id: "/settings",           title: "Settings",           icon: .system("gearshape"),                    activePaths: []),
    ]

    /// The icon of a tab's place (`place` of TopChromeTabItem): the rail's own, or one for the kind of file.
    static func icon(ofPlace place: String?) -> RailIcon {
        switch place {
        case "file:pdf", "file:epub": return .system("book.closed")
        case "file:drawing": return .system("scribble.variable")
        case "file:image": return .system("photo")
        case "/ai-activity", "/worked-on": return .system("chart.bar")
        case "/board": return .system("square.grid.2x2")
        default: break
        }
        guard let place, !place.hasPrefix("file:") else { return .system("doc.text") }
        return visibleTabs(optionalIds: optionalTabIds, personal: storedPersonalTabs())
            .first(where: { $0.id == place || $0.activePaths.contains(place) })?.icon ?? .system("doc.text")
    }

    /// Resolve the selected tab from a current path. Used when React pushes
    /// route changes to Swift so the rail highlight stays in sync.
    func selectTab(forPath path: String) {
        if let match = tabs.first(where: { $0.id == path || $0.activePaths.contains(path) }) {
            selectedId = match.id
        }
    }

}

struct RailView: View {
    @ObservedObject var headerState: DrawerHeaderState
    @ObservedObject var railState: RailState
    var onSelect: (RailTab) -> Void
    var onClose: () -> Void

    // Follows the trait override RootShellViewController applies to the drawer
    // container when the web reports a dark surface (isTopBarDark).
    @Environment(\.colorScheme) private var colorScheme
    @Environment(\.accessibilityReduceTransparency) private var isSolid

    var body: some View {
        VStack(spacing: 0) {
            DrawerHeaderView(state: headerState, onClose: onClose)

            ScrollView {
                VStack(spacing: 2) {
                    ForEach(railState.tabs) { tab in
                        RailRow(
                            tab: tab,
                            isSelected: tab.id == railState.selectedId,
                            onTap: { onSelect(tab) }
                        )
                    }
                }
                .padding(.horizontal, 8)
                .padding(.top, 8)
                // On the iPhone the dock stays over the drawer: its last row scrolls clear of it.
                .padding(.bottom, UIDevice.current.userInterfaceIdiom == .phone ? 76 : 24)
            }
        }
        // Frosted material in BOTH schemes (was an opaque beige sheet in
        // light mode, which read as flat web furniture next to the glass
        // chrome). The page behind shows through the blur; the gradient is
        // a whisper of tint for row legibility.
        .background {
            ZStack {
                Rectangle().fill(isSolid ? AnyShapeStyle(Color(UIColor.secondarySystemBackground)) : AnyShapeStyle(.ultraThinMaterial))
                LinearGradient(
                    stops: colorScheme == .dark
                        ? [
                            .init(color: .black.opacity(0.28), location: 0.0),
                            .init(color: .black.opacity(0.12), location: 1.0),
                        ]
                        : [
                            .init(color: .white.opacity(0.4), location: 0.0),
                            .init(color: .white.opacity(0.12), location: 1.0),
                        ],
                    startPoint: .top,
                    endPoint: .bottom
                )
            }
            .ignoresSafeArea()
        }
    }
}

private struct RailRow: View {
    let tab: RailTab
    let isSelected: Bool
    let onTap: () -> Void

    @Environment(\.colorScheme) private var colorScheme
    @Environment(\.colorSchemeContrast) private var contrast
    @State private var pressed: Bool = false
    /// Grows with the system's text size; under the usual size it stays.
    @ScaledMetric(relativeTo: .body) private var titleSize: CGFloat = 16

    private var selectedFill: Color {
        if contrast == .increased { return Color.primary.opacity(0.2) }
        return colorScheme == .dark ? Color.white.opacity(0.10) : Color.white.opacity(0.7)
    }

    private var pressedFill: Color {
        colorScheme == .dark ? Color.white.opacity(0.05) : Color.black.opacity(0.04)
    }

    private var mutedIconColor: Color {
        if contrast == .increased { return .primary }
        return colorScheme == .dark ? Color(white: 0.72) : Color(white: 0.35)
    }

    var body: some View {
        Button(action: onTap) {
            HStack(spacing: 14) {
                iconView
                    .frame(width: 28, height: 28)

                Text(tab.title)
                    .font(.system(size: max(16, titleSize), weight: isSelected ? .semibold : .regular))
                    .foregroundColor(.primary)
                    .multilineTextAlignment(.leading)

                Spacer(minLength: 0)
            }
            .padding(.horizontal, 12)
            .padding(.vertical, 12)
            .frame(maxWidth: .infinity, alignment: .leading)
            .contentShape(Rectangle())
            .background(
                RoundedRectangle(cornerRadius: 10)
                    .fill(isSelected ? selectedFill : (pressed ? pressedFill : .clear))
            )
        }
        .buttonStyle(PressSaying(pressed: $pressed))
        .accessibilityLabel(tab.title) // and not a personal tab's letters before it
        .accessibilityAddTraits(isSelected ? .isSelected : [])
    }

    private var iconView: some View {
        RailIconView(icon: tab.icon, tint: isSelected ? .primary : mutedIconColor)
    }
}

/// Says when the finger is on the row, and draws nothing itself. Not a drag gesture on the row: that one
/// took the finger from the list, which then did not scroll, and its last rows stayed under the dock.
private struct PressSaying: ButtonStyle {
    @Binding var pressed: Bool

    func makeBody(configuration: Configuration) -> some View {
        configuration.label.onChange(of: configuration.isPressed) { pressed = $0 }
    }
}

/// A place's icon as the rail draws it; the tab cards draw the same one, larger and smaller.
struct RailIconView: View {
    let icon: RailIcon
    let tint: Color
    var scale: CGFloat = 1

    var body: some View {
        switch icon {
        case .system(let name):
            Image(systemName: name)
                .font(.system(size: 18 * scale, weight: .regular))
                .foregroundColor(tint)
        case .template(let name):
            // The bundled lucide/phosphor vector, tinted to match SF Symbol
            // rows: near-black when selected, muted grey otherwise.
            Image(name)
                .renderingMode(.template)
                .resizable()
                .scaledToFit()
                .frame(width: 21 * scale, height: 21 * scale)
                .foregroundColor(tint)
        case .text(let value):
            // Electron renders the same value at text-[12px] font-medium
            // tracking-tight (TextNavIcon).
            Text(value)
                .font(.system(size: 13 * scale, weight: .medium))
                .kerning(-0.2)
                .lineLimit(1)
                .minimumScaleFactor(0.6)
                .frame(width: 21 * scale, height: 21 * scale)
                .foregroundColor(tint)
        case .drawn(let png):
            Image(uiImage: UIImage(data: png) ?? UIImage())
                .renderingMode(.template)
                .resizable()
                .scaledToFit()
                .frame(width: 21 * scale, height: 21 * scale)
                .foregroundColor(tint)
        case .asset(let name):
            // Render the asset like a mini app icon: full bleed with the
            // standard ~22% continuous-corner radius iOS uses for icons.
            Image(name)
                .resizable()
                .scaledToFill()
                .frame(width: 24 * scale, height: 24 * scale)
                .clipShape(RoundedRectangle(cornerRadius: 5.5 * scale, style: .continuous))
        }
    }
}
