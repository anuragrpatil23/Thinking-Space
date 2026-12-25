import Foundation
import Capacitor

/// Native vault tree walker. The JS-side walk did a recursive readdir plus a
/// per-file Filesystem.stat — every one a WKWebView bridge round trip, so a
/// few thousand vault files meant minutes of serialized bridge traffic on
/// every launch/foreground sync. This plugin enumerates the whole tree in ONE
/// native pass (FileManager.enumerator, ~100–300ms for thousands of files)
/// and returns all entries in a single bridge response — the same shape the
/// Electron main-process walk has always had.
@objc(VaultWalkPlugin)
public class VaultWalkPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "VaultWalkPlugin"
    public let jsName = "VaultWalk"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "walk", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "read", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "trash", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "untrash", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "move", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "copy", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "write", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "leftovers", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "list", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stat", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "isThere", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "mkdir", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "remove", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "address", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "versions", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "settleVersions", returnType: CAPPluginReturnPromise),
    ]

    /// Reads for a vault sync. Reading a file iCloud has not downloaded blocks its
    /// thread until the file has come. Capacitor calls every plugin on one serial
    /// queue, so such a read must not run there; a queue of its own, with a cap,
    /// also keeps it from using up the threads `walk` runs on. Twice what a sync asks for at
    /// once: files that never come keep their place here after the page gave up on them.
    private let readQueue: OperationQueue = {
        let queue = OperationQueue()
        queue.maxConcurrentOperationCount = 32
        queue.qualityOfService = .userInitiated
        return queue
    }()

    /// For what a person opens: never behind a sync's reads, which may all be waiting for iCloud.
    private let openQueue: OperationQueue = {
        let queue = OperationQueue()
        queue.maxConcurrentOperationCount = 16
        queue.qualityOfService = .userInitiated
        return queue
    }()

    @objc func read(_ call: CAPPluginCall) {
        guard let root = call.getString("root"), !root.isEmpty,
              let path = call.getString("path"), !path.isEmpty,
              !path.split(separator: "/").contains("..") else {
            call.reject("root and a path inside it are required")
            return
        }
        (call.getBool("forSync") ?? false ? readQueue : openQueue).addOperation {
            var place: (url: URL, root: URL)?
            do {
                let folder = try VaultFolder.root(root)
                let url = try VaultFolder.place(path, in: folder)
                place = (url, folder)
                if call.getBool("bytes") ?? false {
                    call.resolve(["data": try Data(contentsOf: url).base64EncodedString()])
                    return
                }
                call.resolve(["data": try String(contentsOf: url, encoding: .utf8)])
            } catch let refused as VaultFolder.Refused {
                call.reject(refused.says, refused.code)
            } catch {
                // As certain as `isThere`, so the page need not ask that too.
                let isMissing = VaultFolder.isNotThere(error as NSError) && place.map { (try? VaultFolder.isThere($0.url, in: $0.root)) == false } == true
                call.reject("Cannot read \(path): \(error.localizedDescription)", isMissing ? VaultFolder.notThereCode : nil)
            }
        }
    }

    // MARK: - Changing files: trash, untrash, move, copy
    //
    // Each inside NSFileCoordinator, so that iCloud and any other app with the file open know of it,
    // and at the addresses the coordinator gives. It may wait until iCloud has brought the file down,
    // so never on Capacitor's queue. Nothing here removes or replaces a file of the person's.

    private let fileQueue: OperationQueue = {
        let queue = OperationQueue()
        queue.maxConcurrentOperationCount = 4
        queue.qualityOfService = .userInitiated
        return queue
    }()

    /// Where `trash` put things in this run. Only these come back: the page cannot name any other
    /// file on the device and have it moved into the vault.
    private var trashed: Set<String> = []
    private let trashedLock = NSLock()

    private struct Refused: Error { let code: String?; let says: String }

    /// The system's own words, but for a full device: those name the hidden file the text was being put in.
    private static func said(_ error: Error) -> String {
        let error = error as NSError
        let isFull = error.domain == NSCocoaErrorDomain && error.code == NSFileWriteOutOfSpaceError || error.domain == NSPOSIXErrorDomain && error.code == Int(ENOSPC)
        return isFull ? "There is no room left on this device." : error.localizedDescription
    }

    /// A file or folder to change: inside the folder that was chosen, and by no link on the way.
    private func insideURL(_ call: CAPPluginCall, _ key: String = "path") throws -> URL {
        let root = try VaultFolder.root(call.getString("root") ?? "")
        let url = try VaultFolder.place(call.getString(key) ?? "", in: root)
        try VaultFolder.refuseLinks(url, in: root)
        return url
    }

    /// Runs `work` beside the plugin queue and answers the call with what came of it.
    private func changing(_ call: CAPPluginCall, _ work: @escaping () throws -> [String: Any]) {
        fileQueue.addOperation {
            do {
                call.resolve(try work())
            } catch let refused as Refused {
                call.reject(refused.says, refused.code)
            } catch let refused as VaultFolder.Refused {
                call.reject(refused.says, refused.code)
            } catch {
                call.reject(Self.said(error))
            }
        }
    }

    /// One coordinated access: the coordinator's own error, then the work's.
    private func coordinated(_ access: (NSFileCoordinator, NSErrorPointer, (() throws -> Void) -> Void) -> Void) throws {
        var refused: NSError?
        var failed: Error?
        access(NSFileCoordinator(), &refused) { work in
            do { try work() } catch { failed = error }
        }
        if let error = refused ?? failed { throw error }
    }

    /// Something else has that name. The same file under other capitals is not something else.
    private func refuseTaken(_ url: URL, by source: URL? = nil) throws {
        let fm = FileManager.default
        guard fm.fileExists(atPath: url.path) else { return }
        if let source,
           let one = try? fm.attributesOfItem(atPath: source.path)[.systemFileNumber] as? Int,
           let other = try? fm.attributesOfItem(atPath: url.path)[.systemFileNumber] as? Int,
           one == other { return }
        throw Refused(code: "EXISTS", says: "Something else has that name")
    }

    /// Into the Trash or not at all: what cannot go there stays where it is.
    @objc func trash(_ call: CAPPluginCall) {
        changing(call) {
            var result: NSURL?
            let url = try self.insideURL(call)
            try self.coordinated { coordinator, error, run in
                coordinator.coordinate(writingItemAt: url, options: .forDeleting, error: error) { at in
                    run { try FileManager.default.trashItem(at: at, resultingItemURL: &result) }
                }
            }
            guard let path = result?.path else { return ["trashedAt": NSNull()] }
            self.trashedLock.withLock { _ = self.trashed.insert(path) }
            return ["trashedAt": path]
        }
    }

    @objc func untrash(_ call: CAPPluginCall) {
        changing(call) {
            let url = try self.insideURL(call)
            guard let trashedAt = call.getString("trashedAt"), self.trashedLock.withLock({ self.trashed.contains(trashedAt) }) else {
                throw Refused(code: nil, says: "Not something deleted since the app was started")
            }
            try self.refuseTaken(url)
            try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
            try self.moveCoordinated(URL(fileURLWithPath: trashedAt), to: url)
            self.trashedLock.withLock { _ = self.trashed.remove(trashedAt) }
            return [:]
        }
    }

    @objc func move(_ call: CAPPluginCall) {
        changing(call) {
            let (from, to) = (try self.insideURL(call), try self.insideURL(call, "newPath"))
            try self.refuseTaken(to, by: from)
            try self.moveCoordinated(from, to: to)
            return [:]
        }
    }

    private func moveCoordinated(_ from: URL, to: URL) throws {
        try coordinated { coordinator, error, run in
            coordinator.coordinate(writingItemAt: from, options: .forMoving, writingItemAt: to, options: .forReplacing, error: error) { source, target in
                run {
                    try self.refuseTaken(target, by: source)
                    coordinator.item(at: source, willMoveTo: target)
                    try FileManager.default.moveItem(at: source, to: target)
                    coordinator.item(at: source, didMoveTo: target)
                }
            }
        }
    }

    /// Made whole in the system's own temporary place and then moved in: a copy that stops halfway
    /// leaves nothing in the vault.
    @objc func copy(_ call: CAPPluginCall) {
        changing(call) {
            let (from, to) = (try self.insideURL(call), try self.insideURL(call, "newPath"))
            try self.refuseTaken(to)
            try self.coordinated { coordinator, error, run in
                coordinator.coordinate(readingItemAt: from, options: [], writingItemAt: to, options: [], error: error) { source, target in
                    run {
                        try self.refuseTaken(target)
                        let fm = FileManager.default
                        let made = (try? fm.url(for: .itemReplacementDirectory, in: .userDomainMask, appropriateFor: target, create: true))
                            ?? fm.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
                        try fm.createDirectory(at: made, withIntermediateDirectories: true)
                        defer { try? fm.removeItem(at: made) }
                        let whole = made.appendingPathComponent(target.lastPathComponent)
                        try fm.copyItem(at: source, to: whole)
                        try fm.moveItem(at: whole, to: target)
                    }
                }
            }
            return [:]
        }
    }

    // MARK: - Looking, folders, and removing the app's own files

    private let lookQueue: OperationQueue = {
        let queue = OperationQueue()
        queue.maxConcurrentOperationCount = 8
        queue.qualityOfService = .userInitiated
        return queue
    }()

    private func answering(_ call: CAPPluginCall, on queue: OperationQueue, _ work: @escaping (URL) throws -> [String: Any]) {
        queue.addOperation {
            do {
                call.resolve(try work(try VaultFolder.root(call.getString("root") ?? "")))
            } catch let refused as VaultFolder.Refused {
                call.reject(refused.says, refused.code)
            } catch {
                call.reject(Self.said(error))
            }
        }
    }

    /// The root itself when no path is given.
    private func looked(_ call: CAPPluginCall, in root: URL) throws -> URL {
        let path = call.getString("path") ?? ""
        return path.isEmpty ? root : try VaultFolder.place(path, in: root)
    }

    private func told(_ entry: VaultFolder.Entry) -> [String: Any] {
        ["name": entry.name, "isFolder": entry.isFolder, "size": entry.size,
         "mtime": entry.changed.timeIntervalSince1970, "ctime": entry.made.timeIntervalSince1970]
    }

    @objc func list(_ call: CAPPluginCall) {
        answering(call, on: lookQueue) { ["entries": try VaultFolder.list(self.looked(call, in: $0)).map(self.told)] }
    }

    @objc func stat(_ call: CAPPluginCall) {
        answering(call, on: lookQueue) { self.told(try VaultFolder.stat(self.looked(call, in: $0))) }
    }

    @objc func isThere(_ call: CAPPluginCall) {
        answering(call, on: lookQueue) { ["isThere": try VaultFolder.isThere(self.looked(call, in: $0), in: $0)] }
    }

    @objc func mkdir(_ call: CAPPluginCall) {
        answering(call, on: lookQueue) { root in
            let url = try self.looked(call, in: root)
            if url != root { try VaultFolder.refuseLinks(url, in: root) }
            try FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
            return [:]
        }
    }

    /// Where the system finds it, for handing it to another app.
    @objc func address(_ call: CAPPluginCall) {
        answering(call, on: lookQueue) { ["url": try self.looked(call, in: $0).absoluteString] }
    }

    /// One file, for good: the app's own (a settled draft, an old revision). What a person deletes goes to `trash`.
    @objc func remove(_ call: CAPPluginCall) {
        changing(call) {
            let root = try VaultFolder.root(call.getString("root") ?? "")
            let url = try self.insideURL(call)
            try self.coordinated { coordinator, error, run in
                coordinator.coordinate(writingItemAt: url, options: .forDeleting, error: error) { at in
                    run { try VaultFolder.removeFile(at, in: root) }
                }
            }
            return [:]
        }
    }

    // MARK: - Writing (VaultFileWrite.swift)

    /// Of its own: a write that waits for iCloud must not hold up a move or a read, nor they a write.
    private let writeQueue: OperationQueue = {
        let queue = OperationQueue()
        queue.maxConcurrentOperationCount = 8
        queue.qualityOfService = .userInitiated
        return queue
    }()

    /// Long enough for iCloud to bring a note, short enough that nobody is left wondering.
    private static let writeWaits = 10.0

    /// `data` is a text, or bytes in base64 when `bytes` is set, and so is `expected`: the whole file as it has to
    /// be for this write to go on. `mustBeNew`: only under a name that is free. The page keeps the writes of one
    /// file in their order.
    @objc func write(_ call: CAPPluginCall) {
        writeQueue.addOperation {
            do {
                let root = try VaultFolder.root(call.getString("root") ?? "")
                let isBytes = call.getBool("bytes") ?? false
                guard let given = call.getString("data"), let data = isBytes ? Data(base64Encoded: given) : Data(given.utf8) else {
                    throw Refused(code: nil, says: "data is required")
                }
                var base = VaultFileWrite.Base.anything
                if call.getBool("mustBeNew") ?? false {
                    base = .nothing
                } else if let expected = call.getString("expected") {
                    if isBytes {
                        guard let bytes = Data(base64Encoded: expected) else { throw Refused(code: nil, says: "expected cannot be read") }
                        base = .bytes(bytes)
                    } else {
                        base = .text(expected)
                    }
                }
                try VaultFileWrite.write(data, to: call.getString("path") ?? "", in: root, over: base, within: Self.writeWaits)
                call.resolve()
            } catch let refused as VaultFileWrite.Refused {
                switch refused {
                case .changed: call.reject("This file changed since it was read.", "CHANGED")
                case .gone: call.reject("This file is not there any more.", "GONE")
                case .exists: call.reject("Something else has that name", "EXISTS")
                case .waited(notDownloaded: true): call.reject("Not saved yet: iCloud is still bringing this file to this device.", "WAITED")
                case .waited(notDownloaded: false): call.reject("Not saved yet: iCloud or another app is busy with this file.", "WAITED")
                }
            } catch let refused as Refused {
                call.reject(refused.says, refused.code)
            } catch let refused as VaultFolder.Refused {
                call.reject(refused.says, refused.code)
            } catch {
                call.reject(Self.said(error))
            }
        }
    }

    // MARK: - Two devices, one file (VaultVersions.swift)

    @objc func versions(_ call: CAPPluginCall) {
        answering(call, on: lookQueue) { root in
            ["versions": VaultVersions.beside(try VaultFolder.place(call.getString("path") ?? "", in: root)).map { version -> [String: Any] in
                ["text": version.text, "device": version.device ?? "", "at": (version.at?.timeIntervalSince1970 ?? 0) * 1000]
            }]
        }
    }

    @objc func settleVersions(_ call: CAPPluginCall) {
        writeQueue.addOperation {
            do {
                let texts = (call.getArray("texts") ?? []).compactMap { $0 as? String }
                call.resolve(["left": try VaultVersions.settle(self.insideURL(call), joined: texts, within: Self.writeWaits)])
            } catch let refused as VaultFolder.Refused {
                call.reject(refused.says, refused.code)
            } catch {
                call.reject(Self.said(error))
            }
        }
    }

    /// Texts a write that was ended left beside a name with nothing under it.
    @objc func leftovers(_ call: CAPPluginCall) {
        let excluded = Set(call.getArray("excludedDirNames", String.self) ?? [])
        answering(call, on: readQueue) { root in
            ["files": VaultFileWrite.leftovers(in: root, notIn: excluded).map {
                ["temp": $0.temp, "target": $0.target, "at": $0.at.timeIntervalSince1970 * 1000]
            }]
        }
    }

    @objc func walk(_ call: CAPPluginCall) {
        guard let root = call.getString("root"), !root.isEmpty else {
            call.reject("root is required")
            return
        }
        let extensions = (call.getArray("extensions", String.self) ?? [".md"]).map { $0.lowercased() }
        let excludedDirNames = Set(call.getArray("excludedDirNames", String.self) ?? [])
        let excludedPrefixes = call.getArray("excludedPrefixes", String.self) ?? []

        DispatchQueue.global(qos: .userInitiated).async {
            let fm = FileManager.default
            // Also says when the folder is gone: the enumerator gives no files and no error then, which a sync
            // would take for a vault whose every note was deleted.
            let rootURL: URL
            do {
                rootURL = try VaultFolder.root(root)
            } catch {
                let refused = error as? VaultFolder.Refused
                call.reject(refused?.says ?? error.localizedDescription, refused?.code)
                return
            }

            let keys: Set<URLResourceKey> = [
                .isDirectoryKey, .fileSizeKey, .contentModificationDateKey, .creationDateKey,
            ]
            // skipsHiddenFiles drops dotfiles/dirs AND iCloud `.….icloud`
            // placeholders — matching the JS walk's `startsWith('.')` skip.
            guard let enumerator = fm.enumerator(
                at: rootURL,
                includingPropertiesForKeys: Array(keys),
                options: [.skipsHiddenFiles]
            ) else {
                call.reject("Cannot enumerate \(root)")
                return
            }

            let rootPath = rootURL.standardizedFileURL.path
            var files: [[String: Any]] = []
            files.reserveCapacity(2048)

            for case let url as URL in enumerator {
                let path = url.standardizedFileURL.path
                guard path.hasPrefix(rootPath + "/") else { continue }
                let rel = String(path.dropFirst(rootPath.count + 1))
                let values = try? url.resourceValues(forKeys: keys)

                if values?.isDirectory == true {
                    let name = url.lastPathComponent
                    if excludedDirNames.contains(name)
                        || excludedPrefixes.contains(where: { rel == $0 || rel.hasPrefix($0 + "/") }) {
                        enumerator.skipDescendants()
                    }
                    continue
                }

                if excludedPrefixes.contains(where: { rel == $0 || rel.hasPrefix($0 + "/") }) { continue }
                let ext = "." + url.pathExtension.lowercased()
                guard extensions.contains(ext) else { continue }

                let mtime = values?.contentModificationDate?.timeIntervalSince1970 ?? 0
                let ctime = values?.creationDate?.timeIntervalSince1970 ?? mtime
                files.append([
                    "path": rel,
                    "size": values?.fileSize ?? 0,
                    "mtime": mtime,
                    "ctime": ctime,
                ])
            }

            call.resolve(["files": files])
        }
    }
}
