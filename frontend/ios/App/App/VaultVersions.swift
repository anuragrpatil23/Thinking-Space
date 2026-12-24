import Foundation

/// What iCloud keeps beside a file that two devices changed while apart: one version is the file, and the others
/// lie beside it, where nobody sees them. The page joins their words into the note (joinVersionsOrch.ts), and
/// only then says that they are settled. Nothing here removes a version (docs/contracts/DURABILITY.md).
///
/// Only Foundation here: `scripts/ios-write/try.sh` runs it on the Mac.
enum VaultVersions {
    struct Version { let text: String; let device: String?; let at: Date? }

    /// Its own only for `scripts/ios-write/main.swift`: a real conflict cannot be made up.
    static var unsettled: (URL) -> [NSFileVersion] = { NSFileVersion.unresolvedConflictVersionsOfItem(at: $0) ?? [] }

    /// Those that are on this device and are text; one that is not stays as it is, and is asked for the next time.
    static func beside(_ url: URL) -> [Version] {
        unsettled(url).compactMap { version in
            guard version.hasLocalContents, let text = try? String(contentsOf: version.url, encoding: .utf8) else { return nil }
            return Version(text: text, device: version.localizedNameOfSavingComputer, at: version.modificationDate)
        }
    }

    /// Settles those whose whole text is one of `texts`, letter for letter, and no other: one that iCloud brought
    /// since the page looked has not been joined. Answers with how many are left.
    static func settle(_ url: URL, joined texts: [String], within seconds: Double) throws -> Int {
        var left = 0
        try VaultFileWrite.coordinated(url, within: seconds) { at in
            for version in unsettled(at) {
                let text = try? String(contentsOf: version.url, encoding: .utf8)
                if let text, texts.contains(where: { $0.utf8.elementsEqual(text.utf8) }) { version.isResolved = true } else { left += 1 }
            }
        }
        return left
    }
}
