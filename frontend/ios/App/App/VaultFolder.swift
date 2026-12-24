import Foundation

/// Which folder the file calls of the page may touch: the one the person chose, as the system's own picker gave
/// it, or the app's own Documents. The page says which root it means and never makes one: whatever is run in the
/// page would otherwise write anywhere the sandbox reaches (docs/contracts/SECURITY.md).
///
/// Only Foundation here: `scripts/ios-write/try.sh` runs it on the Mac.
enum VaultFolder {
    struct Refused: Error { let says: String; var code: String? }

    static let bookmarkKey = "vault-folder-bookmark"
    private static let lock = NSLock()
    private static var picked: URL?

    /// From the picker, or from the bookmark of what it gave earlier. From nowhere else.
    static func choose(_ url: URL) { lock.withLock { picked = url } }

    /// The first call of a launch can come before the page has asked for the bookmark, so it is opened here too.
    static func chosen() -> URL? {
        lock.withLock {
            if picked == nil, let data = UserDefaults.standard.data(forKey: bookmarkKey) {
                var isStale = false
                if let url = try? URL(resolvingBookmarkData: data, options: [], relativeTo: nil, bookmarkDataIsStale: &isStale) {
                    _ = url.startAccessingSecurityScopedResource()
                    picked = url
                }
            }
            return picked
        }
    }

    /// The folder `given` means. An absolute one has to be the chosen one; any other is a name in Documents.
    static func root(_ given: String, chosen: URL? = VaultFolder.chosen(),
                     documents: URL = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]) throws -> URL {
        if given.hasPrefix("/") {
            guard let chosen, same(URL(fileURLWithPath: given, isDirectory: true), chosen) else {
                throw Refused(says: "Not the folder that was chosen")
            }
            // Gone, or not permitted any more. Never made again: an empty folder in its place reads as a vault
            // whose every note was deleted, and is in the way when the real one comes back.
            guard (try? FileManager.default.contentsOfDirectory(atPath: chosen.path)) != nil else {
                throw Refused(says: "Your Thinking Space folder cannot be reached. It may have been moved, or iCloud Drive may be off.", code: "NO_FOLDER")
            }
            return chosen
        }
        // The app's own is made with its first file.
        return documents.appendingPathComponent(try clean(given), isDirectory: true)
    }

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
