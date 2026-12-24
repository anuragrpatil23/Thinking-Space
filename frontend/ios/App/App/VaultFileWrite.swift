import Foundation

/// The one way a file of the vault is written on the iPhone and iPad (docs/contracts/DURABILITY.md).
///
/// The new text is made whole beside the file, and then takes its place in one step of the file system, inside
/// NSFileCoordinator: under the file's name there is always the old text or the new one. What the page started
/// from is compared inside that same turn, so a version iCloud brought meanwhile is never written over.
///
/// Only Foundation here, so that `scripts/ios-write/try.sh` can run it on the Mac and end it at every step.
enum VaultFileWrite {
    /// What has to stand there for the write to go on.
    enum Base {
        case anything
        case nothing
        /// The whole file. Never a date: iCloud gives an untouched file a new one.
        case text(String)
        case bytes(Data)
    }

    enum Refused: Error {
        /// There is something else now than the page started from.
        case changed
        /// A text was expected and the file is gone. It is not made again.
        case gone
        case exists
        /// Nobody let us at the file in time. This write will not happen later either.
        case waited(notDownloaded: Bool)
    }

    /// Where a write is. The app may end at each of them.
    enum Step: String, CaseIterable { case begun, made, turn, compared, swapped, done }

    /// Whose turn it is: the write's or the time limit's, and only one of them ever has it.
    private final class Turn {
        private let lock = NSLock()
        private var taken = false
        func take() -> Bool { lock.withLock { defer { taken = true }; return !taken } }
    }

    private static let lock = NSLock()
    private static var count = 0
    /// New files whose text stands whole beside a name nothing stands under yet, by that name.
    private static var kept: [String: URL] = [:]

    /// `root` as `VaultFolder.root` gave it.
    static func write(_ data: Data, to path: String, in root: URL, over base: Base, within seconds: Double, step: (Step) -> Void = { _ in }) throws {
        let url = try VaultFolder.place(path, in: root)
        try VaultFolder.refuseLinks(url, in: root)
        step(.begun)
        switch base {
        case .text, .bytes:
            // Gone, or not brought down yet: no folder is made again for it either.
            guard FileManager.default.fileExists(atPath: url.path) || isNotDownloaded(url) else { throw Refused.gone }
        case .anything, .nothing: break
        }
        let made = try makeBeside(url, data)
        step(.made)
        do {
            try coordinated(url, within: seconds) { at in
                step(.turn)
                try VaultFolder.refuseLinks(at, in: root)
                try compare(at, base)
                step(.compared)
                try swap(made, at, onlyIfFree: { if case .nothing = base { return true } else { return false } }())
                step(.swapped)
            }
        } catch {
            letGo(of: made, for: url, after: error)
            throw error
        }
        forget(url)
        step(.done)
    }

    /// The new text, whole and on the disk, under a hidden name in the same folder.
    private static func makeBeside(_ url: URL, _ data: Data) throws -> URL {
        let folder = url.deletingLastPathComponent()
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let number = lock.withLock { count += 1; return count }
        let token = String(UInt32.random(in: .min ... .max), radix: 36)
        // atomicWriteNamingBlock.ts knows this name, and so do the Mac's watcher and its sweep.
        let made = folder.appendingPathComponent(".\(url.lastPathComponent).thinkspc-tmp-1-\(number)-\(token)")
        do {
            try data.write(to: made, options: .withoutOverwriting)
            let handle = try FileHandle(forWritingTo: made)
            defer { try? handle.close() }
            try handle.synchronize()
        } catch {
            // Half a text, with the file untouched.
            try? FileManager.default.removeItem(at: made)
            throw error
        }
        return made
    }

    private static func coordinated(_ url: URL, within seconds: Double, _ work: (URL) throws -> Void) throws {
        let coordinator = NSFileCoordinator()
        let turn = Turn()
        let limit = DispatchWorkItem { if turn.take() { coordinator.cancel() } }
        DispatchQueue.global(qos: .userInitiated).asyncAfter(deadline: .now() + seconds, execute: limit)
        defer { limit.cancel() }
        var refused: NSError?
        var failed: Error?
        var worked = false
        // Not `.forReplacing`: another app with the note open is then told that it was deleted.
        coordinator.coordinate(writingItemAt: url, options: [], error: &refused) { at in
            // Too late: the page has been told that this was not saved, and may have written since.
            guard turn.take() else { return }
            worked = true
            do { try work(at) } catch { failed = error }
        }
        if let failed { throw failed }
        if worked { return }
        if let refused, turn.take() { throw refused }
        throw Refused.waited(notDownloaded: isNotDownloaded(url))
    }

    static func isNotDownloaded(_ url: URL) -> Bool {
        let status = try? url.resourceValues(forKeys: [.ubiquitousItemDownloadingStatusKey]).ubiquitousItemDownloadingStatus
        return status != nil && status != .current
    }

    private static func compare(_ at: URL, _ base: Base) throws {
        let isThere = FileManager.default.fileExists(atPath: at.path)
        switch base {
        case .anything: return
        case .nothing: if isThere { throw Refused.exists }
        // By its bytes, also when it is read as the page read it: `==` takes two spellings of é for one text.
        case .text(let text):
            guard isThere else { throw Refused.gone }
            if try Data(contentsOf: at) == Data(text.utf8) { return }
            guard try String(contentsOf: at, encoding: .utf8).utf8.elementsEqual(text.utf8) else { throw Refused.changed }
        case .bytes(let bytes):
            guard isThere else { throw Refused.gone }
            guard try Data(contentsOf: at) == bytes else { throw Refused.changed }
        }
    }

    /// One step of the file system: the name goes from the old text to the new one.
    private static func swap(_ made: URL, _ at: URL, onlyIfFree: Bool) throws {
        let fm = FileManager.default
        if let old = try? fm.attributesOfItem(atPath: at.path) {
            let same = old.filter { $0.key == .creationDate || $0.key == .posixPermissions }
            try? fm.setAttributes(same, ofItemAtPath: made.path)
        }
        guard (onlyIfFree ? renamex_np(made.path, at.path, UInt32(RENAME_EXCL)) : rename(made.path, at.path)) == 0 else {
            if errno == EEXIST { throw Refused.exists }
            throw NSError(domain: NSPOSIXErrorDomain, code: Int(errno))
        }
        let folder = open(at.deletingLastPathComponent().path, O_RDONLY)
        if folder >= 0 { fsync(folder); close(folder) }
    }

    /// What was made goes when the old text is safely there. With nothing under the name it may be the only
    /// text there is: it stays, the newest one of them, and is offered as a draft (`leftovers`).
    private static func letGo(of made: URL, for url: URL, after error: Error) {
        if case Refused.gone = error { try? FileManager.default.removeItem(at: made); return }
        if FileManager.default.fileExists(atPath: url.path) { try? FileManager.default.removeItem(at: made); forget(url); return }
        let before = lock.withLock { () -> URL? in defer { kept[url.path] = made }; return kept[url.path] }
        if let before { try? FileManager.default.removeItem(at: before) }
    }

    private static func forget(_ url: URL) {
        if let before = lock.withLock({ kept.removeValue(forKey: url.path) }) { try? FileManager.default.removeItem(at: before) }
    }

    /// Texts left beside a name with nothing under it, by a write that was ended: what they were to become, and when.
    /// Not those of the last minute, which may be on their way, nor in hidden folders, where nothing is a note.
    static func leftovers(in root: URL, notIn excluded: Set<String>, olderThan seconds: Double = 60) -> [(temp: String, target: String, at: Date)] {
        let fm = FileManager.default
        let base = root.standardizedFileURL.path
        guard let all = fm.enumerator(at: root, includingPropertiesForKeys: [.isDirectoryKey, .contentModificationDateKey]) else { return [] }
        var found: [(temp: String, target: String, at: Date)] = []
        for case let url as URL in all {
            let name = url.lastPathComponent
            let values = try? url.resourceValues(forKeys: [.isDirectoryKey, .contentModificationDateKey])
            if values?.isDirectory == true {
                if name.hasPrefix(".") || excluded.contains(name) { all.skipDescendants() }
                continue
            }
            guard name.hasPrefix("."), let mark = name.range(of: ".thinkspc-tmp-", options: .backwards),
                  name[mark.upperBound...].range(of: "^[0-9]+-[0-9]+-[0-9a-z]+$", options: .regularExpression) != nil,
                  let at = values?.contentModificationDate, -at.timeIntervalSinceNow > seconds,
                  case let folder = url.standardizedFileURL.deletingLastPathComponent(), (folder.path + "/").hasPrefix(base + "/") else { continue }
            let target = String(name[name.index(after: name.startIndex)..<mark.lowerBound])
            guard !target.isEmpty, !fm.fileExists(atPath: folder.appendingPathComponent(target).path),
                  !fm.fileExists(atPath: folder.appendingPathComponent(".\(target).icloud").path) else { continue }
            let inside = String(folder.path.dropFirst(base.count + 1))
            let lead = inside.isEmpty ? "" : inside + "/"
            found.append((lead + name, lead + target, at))
        }
        return found
    }
}
