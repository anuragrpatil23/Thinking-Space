import CryptoKit
import SwiftUI
import UIKit
import WebKit

/// The small pictures on the tab cards: one for each tab, of the page as it was when it was left.
///
/// Taken from what is on the screen, at the size of a card, and kept as small files in the app's
/// caches folder (never in the vault). In memory only while the cards are shown.
/// docs/reference/blocks/ios-tab-pictures.md
final class TabPictures: ObservableObject {
    struct Picture {
        let image: UIImage
        /// The colour at the picture's foot: a page wider than high ends above the card's, and goes on in it.
        let ground: Color

        init(_ image: UIImage) {
            self.image = image
            ground = Color(uiColor: Self.foot(of: image) ?? .systemBackground)
        }

        private static func foot(of image: UIImage) -> UIColor? {
            // Not the very last rows, which can be a blend with nothing.
            guard let cg = image.cgImage, cg.height > 8, let row = cg.cropping(to: CGRect(x: 0, y: cg.height - 6, width: cg.width, height: 1)) else { return nil }
            var dot = [UInt8](repeating: 0, count: 4)
            guard let context = CGContext(data: &dot, width: 1, height: 1, bitsPerComponent: 8, bytesPerRow: 4, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return nil }
            context.draw(row, in: CGRect(x: 0, y: 0, width: 1, height: 1))
            return UIColor(red: CGFloat(dot[0]) / 255, green: CGFloat(dot[1]) / 255, blue: CGFloat(dot[2]) / 255, alpha: 1)
        }
    }

    /// By tab id, and only while the cards are open.
    @Published private(set) var shown: [String: Picture] = [:]

    private static let folder = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
        .appendingPathComponent("tab-pictures", isDirectory: true)
    /// Files are written, read and cleared one after the other, off the main thread.
    private static let files = DispatchQueue(label: "tab-pictures", qos: .utility)

    private var cardsOpen = false
    private var keyboardUp = false
    /// The tab, and its name then, whose picture was taken just before something of ours covered the page.
    private var beforeCover: (tab: String, label: String)?
    /// The tab whose picture is done, though the page has still to say that it leaves it.
    private var done: (tab: String, at: CFTimeInterval)?
    private var open: Set<String> = []

    init() {
        let center = NotificationCenter.default
        center.addObserver(self, selector: #selector(keyboardComes), name: UIResponder.keyboardWillShowNotification, object: nil)
        center.addObserver(self, selector: #selector(keyboardWent), name: UIResponder.keyboardDidHideNotification, object: nil)
    }

    @objc private func keyboardComes() { keyboardUp = true }
    @objc private func keyboardWent() { keyboardUp = false }

    // MARK: - Taking

    /// The page is still free: the cards, the search or the drawer are about to come over it.
    func pageWillBeCovered(_ webView: WKWebView?, tab: TopChromeTabItem?, look: String, pageTop: CGFloat) {
        guard let tab, !keyboardUp else { return }
        beforeCover = (tab.id, tab.label)
        take(webView, tab: tab.id, look: look, pageTop: pageTop)
    }

    /// A tap of the shell's own takes this tab from the front. Called right after the page was told: its
    /// next drawing reaches the screen on this same thread, so what is copied here is still this tab.
    func leaveByTap(_ webView: WKWebView?, tab: TopChromeTabItem?, look: String, pageTop: CGFloat) {
        guard let tab, !keyboardUp else { return }
        done = (tab.id, CACurrentMediaTime())
        if cardsOpen, beforeCover?.tab == tab.id { return } // taken as the cards came up
        take(webView, tab: tab.id, look: look, pageTop: pageTop)
    }

    /// The page says that another tab comes to the front. Of a covered page there is the picture from before it was covered, or none.
    /// True when one was taken only now, and may have come too late.
    func leave(_ webView: WKWebView?, tab: TopChromeTabItem, covered: Bool, look: String, pageTop: CGFloat) -> Bool {
        let before = beforeCover
        beforeCover = nil
        defer { done = nil }
        // A tap that led nowhere is not remembered for long.
        if let done, done.tab == tab.id, CACurrentMediaTime() - done.at < 2 { return false }
        guard covered || keyboardUp else {
            take(webView, tab: tab.id, look: look, pageTop: pageTop)
            return true
        }
        if before?.tab != tab.id || before?.label != tab.label { forget(tab.id) }
        return false
    }

    /// `afterScreenUpdates` is off: that copies what is on the glass now, at once and in this process,
    /// where waiting for the page would give the next tab's.
    private func take(_ webView: WKWebView?, tab: String, look: String, pageTop: CGFloat) {
        guard let webView, webView.window != nil else { return }
        let size = webView.bounds.size
        guard size.width > 0, size.height > pageTop else { return }
        let config = WKSnapshotConfiguration()
        config.afterScreenUpdates = false
        let shrunk = NativeTabGridMetrics.pictureWidth / size.width
        // A whole number of points once it is small: of a part of one, the last row of pixels stays empty.
        let high = (min(size.height - pageTop, size.width / NativeTabGridMetrics.cardAspectRatio) * shrunk).rounded(.down)
        config.rect = CGRect(x: 0, y: pageTop, width: size.width, height: high / shrunk)
        config.snapshotWidth = NSNumber(value: Double(NativeTabGridMetrics.pictureWidth))
        #if DEBUG
        let began = CACurrentMediaTime()
        defer { NSLog("[TabPictures] taken in %.1f ms", (CACurrentMediaTime() - began) * 1000) }
        #endif
        webView.takeSnapshot(with: config) { [weak self] image, _ in
            guard let self, let image else { return }
            if self.cardsOpen { self.shown[tab] = Picture(image) }
            Self.files.async {
                guard let data = image.jpegData(compressionQuality: 0.75) else { return }
                Self.remove(tab)
                try? FileManager.default.createDirectory(at: Self.folder, withIntermediateDirectories: true)
                // A page of somebody's notes: unreadable while the device is locked, as the notes are.
                try? data.write(to: Self.file(tab, look), options: [.atomic, .completeFileProtection])
            }
        }
    }

    // MARK: - The cards

    /// Only pictures in today's look: a light page on a dark card would say what is not so.
    func cardsOpened(tabs: [TopChromeTabItem], look: String) {
        cardsOpen = true
        for tab in tabs where shown[tab.id] == nil {
            Self.files.async { [weak self] in
                guard let image = UIImage(contentsOfFile: Self.file(tab.id, look).path)?.preparingForDisplay() else { return }
                let picture = Picture(image)
                DispatchQueue.main.async {
                    guard let self, self.cardsOpen, self.shown[tab.id] == nil else { return }
                    self.shown[tab.id] = picture
                }
            }
        }
    }

    func cardsClosed() {
        cardsOpen = false
        shown = [:]
    }

    // MARK: - Letting go

    func forget(_ tab: String) {
        shown[tab] = nil
        Self.files.async { Self.remove(tab) }
    }

    /// The tabs there are now: the file of one that was closed goes, and of any this launch never knew.
    func keepOnly(_ tabs: [TopChromeTabItem]) {
        let now = Set(tabs.map(\.id))
        guard !now.isEmpty, now != open else { return }
        open = now
        shown = shown.filter { now.contains($0.key) }
        Self.files.async {
            let names = Set(now.map(Self.name))
            for file in Self.all() where !names.contains(String(file.lastPathComponent.prefix(while: { $0 != "." }))) {
                try? FileManager.default.removeItem(at: file)
            }
        }
    }

    /// Another folder: nothing of the one before stays.
    static func clear() {
        files.async { try? FileManager.default.removeItem(at: folder) }
    }

    // MARK: - Files

    /// `tab.look.jpg`, both as hashes: what the page sends is no part of a path (SECURITY.md).
    private static func file(_ tab: String, _ look: String) -> URL {
        folder.appendingPathComponent("\(name(tab)).\(name(look)).jpg")
    }

    private static func name(_ text: String) -> String {
        SHA256.hash(data: Data(text.utf8)).prefix(12).map { String(format: "%02x", $0) }.joined()
    }

    private static func all() -> [URL] {
        (try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)) ?? []
    }

    private static func remove(_ tab: String) {
        let start = name(tab) + "."
        for file in all() where file.lastPathComponent.hasPrefix(start) { try? FileManager.default.removeItem(at: file) }
    }
}
