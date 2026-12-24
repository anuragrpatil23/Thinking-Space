import UIKit
import Capacitor

/// The app's menu: what an iPad shows while ⌘ is held, and in its menu bar. It is made from the list
/// the Mac's menu is made from (electron/src/lego_blocks/appCommands.json), and like there an item has
/// no command of its own: it presses the key the page already answers to, or opens an address it has.
struct AppCommand: Decodable {
    /// Where the iPad differs: no second window, so ⌘N is a new note.
    struct Pad: Decodable { let key: String?; let request: String? }

    let id: String
    let menu: String
    let title: String
    let key: String?
    let code: String?
    let route: String?
    let pad: Pad?

    static let all: [AppCommand] = {
        guard let url = Bundle.main.url(forResource: "appCommands", withExtension: "json"),
              let data = try? Data(contentsOf: url),
              let list = try? JSONDecoder().decode([AppCommand].self, from: data) else {
            assertionFailure("appCommands.json is missing or does not read")
            return []
        }
        return list
    }()

    var element: UIMenuElement {
        guard let input = pad?.key ?? key else {
            return UICommand(title: title, action: #selector(AppDelegate.runAppCommand(_:)), propertyList: id)
        }
        let command = UIKeyCommand(title: title, action: #selector(AppDelegate.runAppCommand(_:)), input: input, modifierFlags: .command, propertyList: id)
        command.wantsPriorityOverSystemBehavior = true
        return command
    }

    /// Every value is from the list in the app's own bundle.
    var script: String {
        func literal(_ value: Any) -> String {
            (try? JSONSerialization.data(withJSONObject: value, options: .fragmentsAllowed)).flatMap { String(data: $0, encoding: .utf8) } ?? "null"
        }
        if let request = pad?.request {
            return "window.dispatchEvent(new CustomEvent('ltm:app-request', { detail: \(literal(request)) }));0"
        }
        if let route { return "location.hash = \(literal(route));0" }
        let press: [String: Any] = ["key": key ?? "", "code": code ?? "", "metaKey": true, "bubbles": true, "cancelable": true]
        return "(document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', \(literal(press))));0"
    }
}

extension AppDelegate {
    override func buildMenu(with builder: UIMenuBuilder) {
        super.buildMenu(with: builder)
        guard builder.system == .main else { return }
        func rows(_ menu: String) -> [UIMenuElement] { AppCommand.all.filter { $0.menu == menu }.map(\.element) }
        func part(_ menu: String) -> UIMenu { UIMenu(options: .displayInline, children: rows(menu)) }
        // The system's own Find and Close have the same keys, and nothing here to act on.
        builder.remove(menu: .find)
        builder.remove(menu: .close)
        builder.remove(menu: .format)
        builder.replace(menu: .preferences, with: part("app"))
        builder.insertChild(part("file"), atStartOfMenu: .file)
        builder.insertChild(part("edit"), atEndOfMenu: .edit)
        builder.insertChild(part("view"), atStartOfMenu: .view)
        builder.insertSibling(UIMenu(title: "Go", children: rows("go")), afterMenu: .view)
    }

    /// The end of every responder chain, so it is reached whatever has the focus.
    @objc func runAppCommand(_ sender: UICommand) {
        guard let id = sender.propertyList as? String, let command = AppCommand.all.first(where: { $0.id == id }) else { return }
        let window = UIApplication.shared.connectedScenes.compactMap { ($0 as? UIWindowScene)?.keyWindow }.first
        (window?.rootViewController as? RootShellViewController)?.runInPage(command.script)
    }
}
