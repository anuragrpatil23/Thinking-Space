import XCTest

/// The finger of `npm run look:ios` (look-ios.mjs): it drives the installed look build by its bundle
/// id, from outside, as a person would. It reads a plan (a list of pages, each with its steps),
/// takes each step, and after each one keeps a picture and what the page says of itself
/// (lookAskBlock.ts). A step that fails is written down, and the next page is opened.
///
/// Nothing here belongs to the app's own project, and no ship builds it.
final class LookUITests: XCTestCase {
    struct Plan: Decodable {
        let bundleId: String
        let out: String
        let documents: String
        let settings: [String: String]
        let landscape: Bool
        let pages: [Page]
    }

    struct Page: Decodable {
        let name: String
        let route: String
        let steps: [String]
    }

    struct Failed: Error { let says: String }

    private var plan: Plan!
    private var app: XCUIApplication!
    private var asked = 0
    private let run = UUID().uuidString.prefix(6)

    override func setUp() { continueAfterFailure = true }

    func testLook() throws {
        guard let path = ProcessInfo.processInfo.environment["LOOK_PLAN"] else {
            throw XCTSkip("run by npm run look:ios")
        }
        plan = try JSONDecoder().decode(Plan.self, from: Data(contentsOf: URL(fileURLWithPath: path)))
        app = XCUIApplication(bundleIdentifier: plan.bundleId)
        XCUIDevice.shared.orientation = .portrait
        app.launch()
        for page in plan.pages { open(page) }
        XCUIDevice.shared.orientation = .portrait
    }

    // MARK: - A page and its steps

    private func open(_ page: Page) {
        XCUIDevice.shared.orientation = plan.landscape ? .landscapeLeft : .portrait
        var step = "open"
        do {
            if app.state != .runningForeground { app.activate() }
            // A sheet of the shell's own stays open over the next page.
            if app.sheets.firstMatch.exists || app.popovers.firstMatch.exists || app.buttons["Done"].exists { app.terminate(); app.launch() }
            var state = try ask(["set": plan.settings, "route": page.route, "fresh": true], within: 60)
            state = try ask(["settle": true], within: 30)
            pause(0.8)
            keep(page, 0, step, state)
            for (at, next) in page.steps.enumerated() {
                step = next
                try take(next)
                state = (try? ask(["settle": true], within: 25)) ?? [:]
                pause(0.6)
                keep(page, at + 1, next, state)
            }
        } catch {
            let says = (error as? Failed)?.says ?? "\(error)"
            keep(page, 99, step, ["failed": says])
        }
    }

    /// The keys of a keyboard that have no letter, by the name a step gives them.
    private static let keys: [String: XCUIKeyboardKey] = ["tab": .tab, "escape": .escape, "return": .return, "space": .space, "up": .upArrow, "down": .downArrow, "left": .leftArrow, "right": .rightArrow, "delete": .delete, "f6": .F6]

    private func modifiers(_ names: [String]) -> XCUIElement.KeyModifierFlags {
        let all: [String: XCUIElement.KeyModifierFlags] = ["cmd": .command, "shift": .shift, "alt": .option, "ctrl": .control]
        return names.reduce(into: []) { flags, name in if let one = all[name] { flags.insert(one) } }
    }

    private func take(_ step: String) throws {
        let parts = step.split(separator: ":", maxSplits: 1).map(String.init)
        let rest = parts.count > 1 ? parts[1] : ""
        switch parts[0] {
        case "tap" where rest.contains(","): spot(try point(rest)).tap()
        case "double": try found(rest).doubleTap()
        case "hold": (rest.contains(",") ? spot(try point(rest)) : try found(rest)).press(forDuration: 0.9)
        case "type": app.typeText(rest)
        // key:cmd+k, key:cmd+shift+z
        case "key":
            let named = rest.split(separator: "+").map(String.init)
            let held = modifiers(named.dropLast())
            if let key = Self.keys[named.last ?? ""] { app.typeKey(key, modifierFlags: held) } else { app.typeKey(named.last ?? "", modifierFlags: held) }
        case "see": if !named(rest).waitForExistence(timeout: 20) { throw Failed(says: "\"\(rest)\" did not come") }
        case "gone": if !named(rest).waitForNonExistence(timeout: 20) { throw Failed(says: "\"\(rest)\" is still there") }
        case "wait": pause(Double(rest) ?? 1)
        // Slow, and lifted at rest: the page stays where it was put.
        case "scroll": try drag(rest, speed: 500, hold: 0.25)
        // Quick, and let go: the page runs on, and bounces at its end.
        case "flick": try drag(rest, speed: 3000, hold: 0)
        // drag:x,y>x,y,3000: with a speed (points a second) the finger is let go while it moves.
        case "drag":
            let ends = rest.split(separator: ">").map(String.init)
            guard ends.count == 2 else { throw Failed(says: "drag:x,y>x,y") }
            let to = ends[1].split(separator: ",").map(String.init)
            let speed = to.count == 3 ? Double(to[2]) : nil
            spot(try point(ends[0])).press(forDuration: speed == nil ? 0.05 : 0.02, thenDragTo: spot(try point(to.prefix(2).joined(separator: ","))), withVelocity: XCUIGestureVelocity(speed ?? 700), thenHoldForDuration: speed == nil ? 0.1 : 0)
        case "edge": spot(CGVector(dx: 1, dy: 0.5)).press(forDuration: 0.02, thenDragTo: spot(CGVector(dx: 0.8, dy: 0.5)), withVelocity: 1200, thenHoldForDuration: 0)
        case "pinch":
            let scale = CGFloat(Double(rest) ?? 0.6)
            app.webViews.firstMatch.pinch(withScale: scale, velocity: scale > 1 ? 1.5 : -1.5)
        case "turn": XCUIDevice.shared.orientation = rest == "portrait" ? .portrait : .landscapeLeft; pause(1)
        case "system": XCUIDevice.shared.appearance = rest == "dark" ? .dark : .light; pause(0.5)
        case "leave":
            XCUIDevice.shared.press(.home)
            pause(Double(rest) ?? 2)
            app.activate()
            pause(0.8)
        case "again": app.terminate(); app.launch(); pause(3)
        // cut:0.3,words: types them, and ends the app that many seconds after the last key.
        case "cut":
            let given = rest.split(separator: ",", maxSplits: 1).map(String.init)
            guard given.count == 2, let after = Double(given[0]) else { throw Failed(says: "cut:SECONDS,words") }
            app.typeText(given[1])
            if after > 0 { Thread.sleep(forTimeInterval: after) }
            app.terminate(); app.launch(); pause(3)
        // away:0,words: types them, goes to the home screen at once, and ends the app there that many seconds later.
        case "away":
            let given = rest.split(separator: ",", maxSplits: 1).map(String.init)
            guard given.count == 2, let after = Double(given[0]) else { throw Failed(says: "away:SECONDS,words") }
            app.typeText(given[1])
            XCUIDevice.shared.press(.home)
            if after > 0 { Thread.sleep(forTimeInterval: after) }
            app.terminate(); app.launch(); pause(3)
        // As iOS does it: ended while it is behind something else, not in front of the person.
        case "ended": XCUIDevice.shared.press(.home); pause(2); app.terminate(); app.launch(); pause(3)
        // What was asked and done since the last one, or since the page came up (weigh.js), to weigh-N.json.
        case "weigh":
            let said = try ask(["weigh": true], within: 60)
            try JSONSerialization.data(withJSONObject: said["weighed"] ?? [:], options: [.prettyPrinted, .sortedKeys]).write(to: URL(fileURLWithPath: "\(plan.out)/weigh-\(asked).json"))
        case "go": _ = try ask(["go": rest], within: 10)
        case "set":
            let pair = rest.split(separator: "=", maxSplits: 1).map(String.init)
            _ = try ask(["set": [pair[0]: pair.count > 1 ? pair[1] : ""], "route": currentRoute()], within: 60)
        // What the system reads of the whole screen, the shell's bars too.
        case "names": try app.debugDescription.write(toFile: "\(plan.out)/names-\(asked).txt", atomically: true, encoding: .utf8)
        default: try found(step).tap()
        }
    }

    private func currentRoute() -> String {
        let route = (try? ask([:], within: 10))?["route"] as? String ?? "#/"
        return String(route.dropFirst())
    }

    // MARK: - Finding

    private func matching(_ label: String) -> [XCUIElementQuery] {
        let same = NSPredicate(format: "label ==[c] %@ OR identifier == %@ OR placeholderValue ==[c] %@", label, label, label)
        let begins = NSPredicate(format: "label BEGINSWITH[c] %@", label)
        let pressed: [XCUIElement.ElementType] = [.button, .link, .textField, .secureTextField, .textView, .searchField, .switch, .checkBox, .radioButton, .menuItem, .popUpButton, .menuButton, .comboBox, .tab, .cell]
        return pressed.map { app.descendants(matching: $0).matching(same) }
            + [app.staticTexts.matching(same), app.descendants(matching: .any).matching(same)]
            + pressed.prefix(2).map { app.descendants(matching: $0).matching(begins) }
            + [app.staticTexts.matching(begins)]
    }

    private func named(_ label: String) -> XCUIElement {
        app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS[c] %@", label)).firstMatch
    }

    /// The middle of what reads `label`, what takes a press first. A place and not the element: XCTest
    /// refuses an element it takes for covered, and a finger does not.
    private func found(_ label: String) throws -> XCUICoordinate {
        // An iPad window that is not the whole screen stands somewhere on it, which the app's own frame does not say.
        let screens = [app.frame, app.windows.firstMatch.frame]
        for _ in 0..<12 {
            for query in matching(label) where query.firstMatch.exists {
                for element in query.allElementsBoundByIndex.prefix(8) {
                    let box = element.frame
                    if box.width > 0, box.height > 0, screens.contains(where: { $0.contains(CGPoint(x: box.midX, y: box.midY)) }) {
                        return element.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5))
                    }
                }
            }
            pause(0.5)
        }
        throw Failed(says: "\"\(label)\" is not on the screen")
    }

    // MARK: - Places and moves

    /// `200,300` in points, or `0.5,0.3` as a share of the screen.
    private func point(_ text: String) throws -> CGVector {
        let numbers = text.split(separator: ",").compactMap { Double($0.trimmingCharacters(in: .whitespaces)) }
        guard numbers.count == 2 else { throw Failed(says: "a place is x,y, not \"\(text)\"") }
        return CGVector(dx: numbers[0], dy: numbers[1])
    }

    private func spot(_ at: CGVector) -> XCUICoordinate {
        let size = app.frame.size
        let x = at.dx <= 1 && at.dx != 1 ? at.dx * size.width : at.dx
        let y = at.dy <= 1 ? at.dy * size.height : at.dy
        return app.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: x, dy: y))
    }

    /// `down` shows what is further down, as a person says it: the finger goes up. `down 0.3` goes less far.
    private func drag(_ text: String, speed: CGFloat, hold: TimeInterval) throws {
        let words = text.split(separator: " ").map(String.init)
        let far = words.count > 1 ? Double(words[1]) ?? 0.5 : 0.5
        let (x, y): (Double, Double)
        switch words.first {
        case "down": (x, y) = (0, -far)
        case "up": (x, y) = (0, far)
        case "right": (x, y) = (-far, 0)
        case "left": (x, y) = (far, 0)
        default: throw Failed(says: "up, down, left or right, not \"\(text)\"")
        }
        let from = CGVector(dx: 0.5 - x / 2, dy: 0.5 - y / 2)
        let to = CGVector(dx: 0.5 + x / 2, dy: 0.5 + y / 2)
        spot(from).press(forDuration: 0.02, thenDragTo: spot(to), withVelocity: XCUIGestureVelocity(speed), thenHoldForDuration: hold)
    }

    private func pause(_ seconds: Double) { RunLoop.current.run(until: Date(timeIntervalSinceNow: seconds)) }

    // MARK: - The page's own half (lookAskBlock.ts)

    @discardableResult
    private func ask(_ what: [String: Any], within seconds: Double) throws -> [String: Any] {
        asked += 1
        let id = "\(run)-\(asked)"
        var body = what
        body["id"] = id
        let folder = URL(fileURLWithPath: plan.documents).appendingPathComponent("look")
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        try JSONSerialization.data(withJSONObject: body).write(to: folder.appendingPathComponent("ask.json"), options: .atomic)
        let until = Date(timeIntervalSinceNow: seconds)
        while Date() < until {
            pause(0.1)
            guard let data = try? Data(contentsOf: folder.appendingPathComponent("answer.json")),
                  let said = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                  said["id"] as? String == id else { continue }
            return said
        }
        throw Failed(says: "the page did not answer within \(Int(seconds)) s (is this a look build? --build)")
    }

    // MARK: - Pictures

    /// How much lighter or darker the strip behind the clock is than the page just under it, 0 to 255.
    /// The least of the columns: what the page itself draws there is not in all of them.
    private func stripStep(_ image: UIImage, safeTop: Double) -> Int? {
        guard safeTop > 0 else { return nil }
        // A turned device's picture is stored upright with a note to turn it.
        let upright = image.imageOrientation == .up ? image : UIGraphicsImageRenderer(size: image.size).image { _ in image.draw(at: .zero) }
        guard let cg = upright.cgImage else { return nil }
        let scale = Double(cg.width) / Double(image.size.width)
        func light(_ x: Double, _ y: Double) -> Int? {
            guard let dot = cg.cropping(to: CGRect(x: x, y: y, width: 1, height: 1)) else { return nil }
            var rgba = [UInt8](repeating: 0, count: 4)
            let drawn = rgba.withUnsafeMutableBytes { bytes -> Bool in
                guard let context = CGContext(data: bytes.baseAddress, width: 1, height: 1, bitsPerComponent: 8, bytesPerRow: 4, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return false }
                context.draw(dot, in: CGRect(x: 0, y: 0, width: 1, height: 1))
                return true
            }
            return drawn ? (Int(rgba[0]) + Int(rgba[1]) + Int(rgba[2])) / 3 : nil
        }
        let steps = [0.012, 0.42, 0.5, 0.58, 0.988].compactMap { share -> Int? in
            let x = share * Double(cg.width)
            guard let top = light(x, 3 * scale), let under = light(x, (safeTop + 3) * scale) else { return nil }
            return top - under
        }
        return steps.min { abs($0) < abs($1) }
    }

    private func keep(_ page: Page, _ at: Int, _ step: String, _ state: [String: Any]) {
        let file = at == 0 ? page.name : "\(page.name)-\(at)"
        let folder = URL(fileURLWithPath: plan.out)
        let shot = XCUIScreen.main.screenshot()
        try? shot.pngRepresentation.write(to: folder.appendingPathComponent("\(file).png"))
        var line = state
        if let step = stripStep(shot.image, safeTop: Double((state["safeTop"] as? String ?? "").replacingOccurrences(of: "px", with: "")) ?? 0) { line["strip"] = step }
        line["picture"] = "\(file).png"
        line["step"] = step
        guard var data = try? JSONSerialization.data(withJSONObject: line) else { return }
        data.append(0x0A)
        let list = folder.appendingPathComponent("steps.jsonl")
        if let handle = try? FileHandle(forWritingTo: list) {
            handle.seekToEndOfFile()
            handle.write(data)
            try? handle.close()
        } else {
            try? data.write(to: list)
        }
    }
}
