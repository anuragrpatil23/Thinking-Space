import Foundation

/// Which folder the file calls of the page may touch: the one the person chose, as the system's own picker gave
/// it, or the app's own Documents. The page says which root it means and never makes one: whatever is run in the
/// page would otherwise write anywhere the sandbox reaches (docs/contracts/SECURITY.md).
///
/// Only Foundation here: `scripts/ios-write/try.sh` runs it on the Mac.
enum VaultFolder {
    struct Refused: Error { let says: String; var code: String? }

    static let bookmarkKey = "vault-folder-bookmark"
    /// The path the folder had when it was chosen. The page goes on naming it so when the folder is renamed or
    /// moved: all it keeps on the device is kept under that name, and stays there.
    static let nameKey = "vault-folder-chosen-as"
    /// Every folder that was chosen so far: its name, and the bookmark of it.
    static let namesKey = "vault-folders-chosen"
    /// Its own only for `scripts/ios-write/main.swift`, which would leave a file on the Mac.
    static var settings = UserDefaults.standard
    private static let lock = NSLock()
    private static var picked: URL?

    /// From the picker, and from nowhere else. Answers with the name the page is to keep it under: the one it had
    /// if it was chosen before, wherever it is by now, and never one that means another folder.
    static func choose(_ url: URL) -> String {
        lock.withLock {
            var names = settings.dictionary(forKey: namesKey) as? [String: Data] ?? [:]
            // Chosen before the names were kept.
            if let name = settings.string(forKey: nameKey), names[name] == nil { names[name] = settings.data(forKey: bookmarkKey) }
            let before = names.first { _, data in
                var isStale = false
                return (try? URL(resolvingBookmarkData: data, options: [], relativeTo: nil, bookmarkDataIsStale: &isStale)).map { same($0, url) } ?? false
            }
            var name = before?.key ?? url.path, count = 2
            while before == nil, names[name] != nil { name = "\(url.path) (\(count))"; count += 1 }
            picked = url
            // Without one the next start says that the folder cannot be reached: the old one's would open the old folder.
            let bookmark = try? url.bookmarkData(options: .minimalBookmark)
            names[name] = bookmark ?? names[name]
            settings.set(names, forKey: namesKey)
            settings.set(bookmark, forKey: bookmarkKey)
            settings.set(name, forKey: nameKey)
            return name
        }
    }

    /// The system's own answer, which can take as long as iCloud does. Another only for `scripts/ios-write/main.swift`.
    static var resolve: (Data, inout Bool) throws -> URL = { try URL(resolvingBookmarkData: $0, options: [], relativeTo: nil, bookmarkDataIsStale: &$1) }
    /// One asks the system at a time. Never taken with `lock` held: whoever knows the folder already waits for nobody.
    private static let asking = NSLock()

    /// Where the folder is now, asked anew: the bookmark goes with one that was renamed or moved.
    static func reopen() throws -> URL { try asking.withLock { try ask() } }

    private static func ask() throws -> URL {
        guard let data = lock.withLock({ settings.data(forKey: bookmarkKey) }) else { throw notReached }
        var isStale = false
        let url = try resolve(data, &isStale)
        let folder = lock.withLock { () -> URL in
            // Another folder was chosen meanwhile: that one stays.
            guard settings.data(forKey: bookmarkKey) == data else { return picked ?? url }
            if url.path != picked?.path { _ = url.startAccessingSecurityScopedResource() }
            picked = url
            if isStale, let new = try? url.bookmarkData(options: .minimalBookmark) {
                settings.set(new, forKey: bookmarkKey)
                if let name = settings.string(forKey: nameKey) {
                    settings.set((settings.dictionary(forKey: namesKey) ?? [:]).merging([name: new]) { $1 }, forKey: namesKey)
                }
            }
            return url
        }
        if isThrownAway(folder) { throw notReached }
        return folder
    }

    /// The first call of a launch can come before the page has asked for the bookmark, so it is opened here too.
    /// And again when the folder is not where it was: it may have been moved, or be back from there.
    static func chosen() -> URL? {
        if let url = known() { return url }
        return asking.withLock {
            // Whoever was before in the line has asked already.
            if let url = known() { return url }
            _ = try? ask()
            return lock.withLock { picked }
        }
    }

    private static func known() -> URL? {
        lock.withLock { picked }.flatMap { FileManager.default.fileExists(atPath: $0.path) ? $0 : nil }
    }

    /// In Files' "Recently Deleted", where the bookmark goes with it and all of it is erased after some weeks.
    private static func isThrownAway(_ url: URL) -> Bool { url.pathComponents.contains(".Trash") }

    /// The folder `given` means. An absolute one has to be the name of the chosen one; any other is a name in Documents.
    static func root(_ given: String, chosen: URL? = VaultFolder.chosen(), chosenAs: String? = settings.string(forKey: nameKey),
                     documents: URL = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]) throws -> URL {
        if given.hasPrefix("/") {
            // Gone before the app was started, its bookmark leads nowhere, and there is none to compare with.
            guard let chosen else { throw notReached }
            if chosenAs == nil, same(URL(fileURLWithPath: given, isDirectory: true), chosen) {
                // Chosen before the name was kept.
                if lock.withLock({ picked == chosen }) { settings.set(given, forKey: nameKey) }
            } else if chosenAs == nil || parts(URL(fileURLWithPath: given)) != parts(URL(fileURLWithPath: chosenAs!)) {
                throw Refused(says: "Your Thinking Space folder was moved or renamed. Choose it again where it is now.", code: "NO_FOLDER")
            }
            // Gone, or not permitted any more. Never made again: an empty folder in its place reads as a vault
            // whose every note was deleted, and is in the way when the real one comes back.
            guard !isThrownAway(chosen), canBeListed(chosen) else {
                throw notReached
            }
            return chosen
        }
        // The app's own is made with its first file.
        return documents.appendingPathComponent(try clean(given), isDirectory: true)
    }

    /// As certain as listing it, by its first entry alone. This is asked before every file: with a thousand notes in
    /// the folder itself the whole list took a hundred times as long as reading the note.
    static func canBeListed(_ folder: URL) -> Bool {
        guard let opened = opendir(folder.path) else { return false }
        defer { closedir(opened) }
        errno = 0
        return readdir(opened) != nil || errno == 0
    }

    private static let notReached = Refused(says: "Your Thinking Space folder cannot be reached. It may have been moved, or iCloud Drive may be off.", code: "NO_FOLDER")

    /// A file or folder inside the root, and never the root itself.
    static func place(_ path: String, in root: URL) throws -> URL {
        root.appendingPathComponent(try clean(path))
    }

    /// For whatever changes a file: no part of the way below the root is a link, which could lead out of it.
    /// `url` may be where file coordination says the file is by now.
    static func refuseLinks(_ url: URL, in root: URL) throws {
        let (folder, file) = (parts(root), parts(url))
        guard !file.contains(".."), file.count > folder.count, Array(file.prefix(folder.count)) == folder else {
            throw Refused(says: "Not inside the folder that was chosen")
        }
        var at = root
        for part in file.dropFirst(folder.count) {
            at.appendPathComponent(part)
            let type = try? FileManager.default.attributesOfItem(atPath: at.path)[.type] as? FileAttributeType
            if type == .typeSymbolicLink { throw Refused(says: "\(part) is a link to somewhere else, so nothing was changed there") }
        }
    }

    /// One file, for good, and never a folder, whatever takes its place in the same moment: `unlink` itself refuses
    /// one, where `FileManager.removeItem` would take all that is in it.
    static func removeFile(_ url: URL, in root: URL) throws {
        try refuseLinks(url, in: root)
        guard unlink(url.path) != 0 else { return }
        if errno == ENOENT { throw notThere(url) }
        if errno == EPERM || errno == EISDIR { throw Refused(says: "Only a file is removed for good, never a folder") }
        throw NSError(domain: NSPOSIXErrorDomain, code: Int(errno))
    }

    // MARK: - Looking (the plugin answers the page with these)

    struct Entry { let name: String; let isFolder: Bool; let size: Int; let changed: Date; let made: Date }

    /// Everything in one folder, hidden names too: iCloud's stand-ins are among them. Throws when it cannot be listed.
    static func list(_ folder: URL) throws -> [Entry] {
        do {
            return try FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: Array(keys)).map(entry)
        } catch let error as NSError where isNotThere(error) {
            throw notThere(folder)
        }
    }

    static func stat(_ url: URL) throws -> Entry {
        guard FileManager.default.fileExists(atPath: url.path) else { throw notThere(url) }
        return entry(url)
    }

    /// Is there something under this name, counting what iCloud has not brought yet? False only when that is
    /// certain: the nearest folder that exists could be listed and does not have it. Throws when nobody can say.
    static func isThere(_ url: URL, in root: URL) throws -> Bool {
        let fm = FileManager.default
        let standIn = url.deletingLastPathComponent().appendingPathComponent(".\(url.lastPathComponent).icloud")
        if fm.fileExists(atPath: standIn.path) { return true }
        if fm.fileExists(atPath: url.path) {
            // Under other capitals it is another name, which may be free to rename to.
            let real = (try? url.resourceValues(forKeys: [.canonicalPathKey]))?.canonicalPath.map { ($0 as NSString).lastPathComponent }
            return real == nil || real == url.lastPathComponent || real?.lowercased() != url.lastPathComponent.lowercased()
        }
        var above = url.deletingLastPathComponent()
        while !fm.fileExists(atPath: above.path), above.path.count > root.path.count { above.deleteLastPathComponent() }
        // The app's own folder before its first file.
        if !fm.fileExists(atPath: above.path) { return false }
        _ = try fm.contentsOfDirectory(atPath: above.path)
        return false
    }

    private static let keys: Set<URLResourceKey> = [.isDirectoryKey, .fileSizeKey, .contentModificationDateKey, .creationDateKey]

    private static func entry(_ url: URL) -> Entry {
        // A link says what it leads to, as reading it does.
        let values = try? url.resolvingSymlinksInPath().resourceValues(forKeys: keys)
        let changed = values?.contentModificationDate ?? Date(timeIntervalSince1970: 0)
        return Entry(name: url.lastPathComponent, isFolder: values?.isDirectory ?? false, size: values?.fileSize ?? 0, changed: changed, made: values?.creationDate ?? changed)
    }

    /// The page's debug log leaves refusals with this code out (debugLogBlock.ts).
    static let notThereCode = "NOT_THERE"

    static func isNotThere(_ error: NSError) -> Bool {
        error.domain == NSCocoaErrorDomain && (error.code == NSFileNoSuchFileError || error.code == NSFileReadNoSuchFileError)
    }

    private static func notThere(_ url: URL) -> Refused {
        Refused(says: "“\(url.lastPathComponent)” does not exist: no such file or folder", code: notThereCode)
    }

    private static func clean(_ path: String) throws -> String {
        let parts = path.split(separator: "/")
        guard !parts.isEmpty, !parts.contains("."), !parts.contains(".."), !path.contains("\0") else {
            throw Refused(says: "A path inside the folder is required")
        }
        return parts.joined(separator: "/")
    }

    /// The way to a file, told alike for /private/var and /var, which are one folder. By its letters alone:
    /// `standardizedFileURL` leaves /private off only what exists, and then a new file seems to be outside.
    private static func parts(_ url: URL) -> [String] {
        let parts = url.pathComponents
        return parts.count > 2 && parts[1] == "private" && ["var", "tmp", "etc"].contains(parts[2]) ? [parts[0]] + parts.dropFirst(2) : parts
    }

    private static func same(_ one: URL, _ other: URL) -> Bool {
        parts(one.resolvingSymlinksInPath().standardizedFileURL) == parts(other.resolvingSymlinksInPath().standardizedFileURL)
    }
}
