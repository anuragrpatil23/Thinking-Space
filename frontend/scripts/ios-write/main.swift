// Tries VaultFileWrite.swift on the Mac, on made-up files: `scripts/ios-write/try.sh`.
import Foundation

let fm = FileManager.default
let args = CommandLine.arguments
let root = URL(fileURLWithPath: args[1], isDirectory: true)

// The app that ends: a process of its own, gone without a goodbye at the step it is told.
if args.count > 3, args[2] == "end" {
    let base: VaultFileWrite.Base = args[4] == "new" ? .nothing : .text("old")
    try? VaultFileWrite.write(Data("new".utf8), to: "a.md", in: root, over: base, within: 5) { if $0.rawValue == args[3] { _exit(9) } }
    _exit(0)
}

/// Settings that are gone with the run.
final class MadeUpSettings: UserDefaults {
    private var kept: [String: Any] = [:]
    override func set(_ value: Any?, forKey key: String) { kept[key] = value }
    override func data(forKey key: String) -> Data? { kept[key] as? Data }
    override func dictionary(forKey key: String) -> [String: Any]? { kept[key] as? [String: Any] }
    override func string(forKey key: String) -> String? { kept[key] as? String }
}
VaultFolder.settings = MadeUpSettings()

var wrong = 0
func check(_ ok: Bool, _ says: String) { if !ok { wrong += 1 }; print(ok ? "ok   " : "WRONG", says) }
func fresh() -> URL { try? fm.removeItem(at: root); try! fm.createDirectory(at: root, withIntermediateDirectories: true); return root.appendingPathComponent("a.md") }
func put(_ url: URL, _ text: String) { try! Data(text.utf8).write(to: url) }
func text(_ url: URL) -> String? { try? String(contentsOf: url, encoding: .utf8) }
func names() -> [String] { try! fm.contentsOfDirectory(atPath: root.path).sorted() }
func refusal(_ work: () throws -> Void) -> String { do { try work(); return "written" } catch { return "\(error)" } }
func write(_ new: String, _ url: URL, _ base: VaultFileWrite.Base, within: Double = 5, step: (VaultFileWrite.Step) -> Void = { _ in }) -> String {
    refusal { try VaultFileWrite.write(Data(new.utf8), to: String(url.path.dropFirst(root.path.count + 1)), in: root, over: base, within: within, step: step) }
}

for made in ["old", "new"] {
    for step in VaultFileWrite.Step.allCases {
        let note = fresh()
        if made == "old" { put(note, "old") }
        let run = Process(); run.executableURL = URL(fileURLWithPath: args[0]); run.arguments = [root.path, "end", step.rawValue, made]
        try! run.run(); run.waitUntilExit()
        let there = text(note)
        let left = VaultFileWrite.leftovers(in: root, notIn: [], olderThan: -1)
        if made == "old" { check(run.terminationStatus == 9 && (there == "old" || there == "new"), "ended at \(step): the note is \(there ?? "gone")") }
        else { check(run.terminationStatus == 9 && (step == .begun || there == "new" || left.first?.target == "a.md"), "a new note, ended at \(step): \(there ?? (left.isEmpty ? "nothing made yet" : "found beside its name"))") }
    }
}

var note = fresh(); put(note, "old")
check(write("new", note, .text("old")) == "written" && text(note) == "new" && names() == ["a.md"], "written, and nothing beside it")
check(write("x", note, .text("old")) == "changed" && text(note) == "new" && names() == ["a.md"], "another text there: refused, and nothing beside it")
check(write("x", note, .text("new"), step: { if $0 == .made { put(note, "from the Mac") } }) == "changed" && text(note) == "from the Mac", "a version that comes before the turn stays")
check(write("x", note, .nothing) == "exists" && text(note) == "from the Mac", "a name that is taken")
check(write("x", note, .nothing) == "exists" && names() == ["a.md"], "and nothing beside it")
try! fm.removeItem(at: note)
check(write("x", note, .nothing, step: { if $0 == .compared { put(note, "from the Mac") } }) == "exists" && text(note) == "from the Mac", "a name taken after the look: the file system refuses")
try! fm.removeItem(at: note)
check(write("x", note, .text("old")) == "gone" && names().isEmpty, "a file that is gone is not made again")
let away = root.appendingPathComponent("away/b.md")
check(write("x", away, .text("old")) == "gone" && names().isEmpty, "nor its folder")
put(note, "\u{feff}cafe\u{301}")
check(write("x", note, .text("\u{feff}caf\u{e9}")) == "changed", "the same letters spelled otherwise are another text")
let read = text(note)!
check(write("x", note, .text(read)) == "written", "a text with a byte order mark, as it was read")
put(note, "old"); try! fm.setAttributes([.creationDate: Date(timeIntervalSince1970: 1_000_000)], ofItemAtPath: note.path)
_ = write("new", note, .anything)
check((try! fm.attributesOfItem(atPath: note.path)[.creationDate] as! Date).timeIntervalSince1970 == 1_000_000, "the day it was made stays")

// Somebody holds the file longer than we wait.
note = fresh(); put(note, "old")
let holding = DispatchSemaphore(value: 0), free = DispatchSemaphore(value: 0), over = DispatchSemaphore(value: 0)
DispatchQueue.global().async {
    var error: NSError?
    NSFileCoordinator().coordinate(writingItemAt: note, options: [], error: &error) { at in holding.signal(); free.wait(); put(at, "newer") }
    over.signal()
}
holding.wait()
let began = Date()
check(write("late", note, .anything, within: 0.5).hasPrefix("waited") && -began.timeIntervalSinceNow < 2, "held by another: told after \(String(format: "%.1f", -began.timeIntervalSinceNow)) s")
free.signal(); over.wait(); Thread.sleep(forTimeInterval: 0.5)
check(text(note) == "newer" && names() == ["a.md"], "and it does not write later, over what is newer")

// A folder that takes no new name, with nothing there: the old file stands, or nothing half made is left.
note = fresh(); put(note, "old"); try! fm.setAttributes([.posixPermissions: 0o555], ofItemAtPath: root.path)
check(write("new", note, .text("old")) != "written" && text(note) == "old", "a folder that may not be written: the old text stays")
try! fm.setAttributes([.posixPermissions: 0o755], ofItemAtPath: root.path)

// Only the folder that was chosen, and no way out of it.
note = fresh()
let outside = root.deletingLastPathComponent().appendingPathComponent("outside", isDirectory: true)
try! fm.createDirectory(at: outside, withIntermediateDirectories: true); put(outside.appendingPathComponent("b.md"), "theirs")
func isRefused(_ work: () throws -> Void) -> Bool { do { try work(); return false } catch { return error is VaultFolder.Refused } }
func rooted(_ given: String, _ chosen: URL?) -> String? { (try? VaultFolder.root(given, chosen: chosen, documents: outside))?.path }
check(rooted(root.path, root) == root.path && rooted(root.path + "/", root) == root.path, "the chosen folder, as the page names it")
check(rooted(outside.path, root) == nil && rooted("/", root) == nil && rooted(root.path, nil) == nil, "a foreign root, or none chosen: refused")
check(rooted(root.deletingLastPathComponent().path, root) == nil && rooted(root.path + "/a", root) == nil && rooted(root.path + "/../outside", root) == nil, "nor what is above it, below it or reached through it")
check(rooted("My Vault", nil) == outside.path + "/My Vault" && rooted("../x", nil) == nil && rooted("", nil) == nil, "a name is in the app's own Documents, and nowhere else")
let goneFolder = root.deletingLastPathComponent().appendingPathComponent("gone", isDirectory: true)
check(refusal { _ = try VaultFolder.root(goneFolder.path, chosen: goneFolder) }.contains("NO_FOLDER") && !fm.fileExists(atPath: goneFolder.path), "a chosen folder that is gone is said, and not made again")
check(refusal { _ = try VaultFolder.root(goneFolder.path, chosen: nil) }.contains("NO_FOLDER"), "the same when it was gone before the app was started")
let lockedFolder = goneFolder.deletingLastPathComponent().appendingPathComponent("locked")
try fm.createDirectory(at: lockedFolder, withIntermediateDirectories: true)
check((try? VaultFolder.root(lockedFolder.path, chosen: lockedFolder, chosenAs: lockedFolder.path)) != nil, "a chosen folder with nothing in it is there")
chmod(lockedFolder.path, 0)
check(refusal { _ = try VaultFolder.root(lockedFolder.path, chosen: lockedFolder, chosenAs: lockedFolder.path) }.contains("NO_FOLDER"), "one that may not be read any more is said to be gone")
chmod(lockedFolder.path, 0o755)
let here = root.appendingPathComponent("here", isDirectory: true), moved = root.appendingPathComponent("moved", isDirectory: true)
try! fm.createDirectory(at: here, withIntermediateDirectories: true)
VaultFolder.settings.set(try! here.bookmarkData(options: .minimalBookmark), forKey: VaultFolder.bookmarkKey)
try! fm.moveItem(at: here, to: moved)
let whileAway = VaultFolder.chosen()?.lastPathComponent
try! fm.moveItem(at: moved, to: here)
check(whileAway == "moved" && VaultFolder.chosen()?.lastPathComponent == "here", "a folder that was moved and is back is found again without a new start")
// Renamed: the page goes on naming it as it was chosen, and nothing else gets in by that.
put(here.appendingPathComponent("a.md"), "old")
try! fm.moveItem(at: here, to: moved)
func named(_ given: String, _ chosenAs: String?) -> URL? { try? VaultFolder.root(given, chosenAs: chosenAs) }
check(refusal { try VaultFileWrite.write(Data("new".utf8), to: "a.md", in: VaultFolder.root(here.path, chosenAs: here.path), over: .text("old"), within: 5) } == "written"
    && text(moved.appendingPathComponent("a.md")) == "new" && !fm.fileExists(atPath: here.path), "a renamed folder goes on under its new name, and the old one is not made again")
let shortName = here.path.replacingOccurrences(of: "/private/", with: "/")
check(named(shortName, here.path) != nil && named(moved.path, here.path) == nil, "by either spelling, and by no other name")
check(named(outside.path, here.path) == nil && named(here.path + "/../outside", here.path) == nil && named(here.path, nil) == nil && named(root.path, here.path) == nil, "another folder is refused as before")
try! fm.createDirectory(at: here, withIntermediateDirectories: true)
check(named(here.path, here.path)?.lastPathComponent == "moved", "a new folder under the old name is another folder")
try! fm.removeItem(at: here)
let bin = root.appendingPathComponent(".Trash", isDirectory: true); try! fm.createDirectory(at: bin, withIntermediateDirectories: true)
try! fm.moveItem(at: moved, to: bin.appendingPathComponent("moved"))
check(refusal { _ = try VaultFolder.root(here.path, chosenAs: here.path) }.contains("NO_FOLDER") && refusal { _ = try VaultFolder.reopen() }.contains("NO_FOLDER"), "one that was thrown away is gone, though the bookmark goes with it")
try! fm.removeItem(at: bin)
// Chosen anew. What the page keeps on the device is kept under the folder's name, so a folder has one name for good.
VaultFolder.settings.set(nil, forKey: VaultFolder.bookmarkKey)
try! fm.createDirectory(at: here, withIntermediateDirectories: true)
let first = VaultFolder.choose(here)
try! fm.moveItem(at: here, to: moved); _ = try? VaultFolder.reopen()
check(first == here.path && VaultFolder.choose(moved) == first && named(first, first)?.lastPathComponent == "moved", "the renamed folder chosen anew keeps the name it had")
try! fm.createDirectory(at: here, withIntermediateDirectories: true)
let second = VaultFolder.choose(here)
func now(_ given: String) -> String? { try? VaultFolder.root(given).lastPathComponent }
check(second != first && now(second) == "here" && now(first) == nil, "another folder where it was has a name of its own, and the old name does not lead there")
check((try? VaultFolder.reopen())?.lastPathComponent == "here" && VaultFolder.choose(here) == second, "and keeps it")
// The system takes its time to say where the folder is (iCloud): nobody else waits, and a choice made meanwhile stands.
let atOnce = VaultFolder.resolve, asked = DispatchSemaphore(value: 0), answered = DispatchSemaphore(value: 0)
VaultFolder.resolve = { data, isStale in asked.signal(); Thread.sleep(forTimeInterval: 1); return try atOnce(data, &isStale) }
DispatchQueue.global().async { _ = try? VaultFolder.reopen(); answered.signal() }
asked.wait()
let before = Date(), meanwhile = now(second), waited = -before.timeIntervalSinceNow
check(meanwhile == "here" && waited < 0.2, "asked anew where the folder is, the files in it are there all the while (\(Int(waited * 1000)) ms)")
let third = VaultFolder.choose(moved)
answered.wait()
check(VaultFolder.chosen()?.lastPathComponent == "moved" && now(third) == "moved", "another one chosen while it is asked stays chosen")
VaultFolder.resolve = atOnce
_ = VaultFolder.choose(here)
check(VaultFolder.choose(moved) == first && now(first) == "moved" && now(second) == nil, "back to the first: its own name again")
try! fm.removeItem(at: here); try! fm.removeItem(at: moved)
for key in [VaultFolder.bookmarkKey, VaultFolder.nameKey, VaultFolder.namesKey] { VaultFolder.settings.set(nil, forKey: key) }
check(["../outside/b.md", "a/../../outside/b.md", "", "/", "./a.md"].allSatisfy { path in isRefused { _ = try VaultFolder.place(path, in: root) } }, "no .. in a path, and never the folder itself")
put(root.appendingPathComponent("Deep.md"), "x"); put(root.appendingPathComponent(".far.md.icloud"), "")
func there(_ path: String) -> String { do { return try VaultFolder.isThere(VaultFolder.place(path, in: root), in: root) ? "yes" : "no" } catch { return "cannot say" } }
check(there("Deep.md") == "yes" && there("deep.md") == "no" && there("far.md") == "yes" && there("a/b/c.md") == "no", "there, there under other capitals, in iCloud, and not there")
try! fm.createDirectory(at: root.appendingPathComponent("shut"), withIntermediateDirectories: true); try! fm.setAttributes([.posixPermissions: 0], ofItemAtPath: root.appendingPathComponent("shut").path)
check(there("shut/b.md") == "cannot say", "a folder that cannot be listed: nobody can say")
try! fm.setAttributes([.posixPermissions: 0o755], ofItemAtPath: root.appendingPathComponent("shut").path)
check(try! VaultFolder.list(root).map(\.name).sorted() == [".far.md.icloud", "Deep.md", "shut"] && VaultFolder.list(root).first { $0.name == "shut" }!.isFolder, "a folder's list")
check(refusal { _ = try VaultFolder.list(root.appendingPathComponent("none")) }.contains("NOT_THERE") && refusal { _ = try VaultFolder.stat(root.appendingPathComponent("none")) }.contains("NOT_THERE"), "a folder and a file that are not there")
try! fm.createSymbolicLink(at: root.appendingPathComponent("way out"), withDestinationURL: outside)
try! fm.createSymbolicLink(at: root.appendingPathComponent("link.md"), withDestinationURL: outside.appendingPathComponent("b.md"))
check(["way out/b.md", "way out/new.md", "link.md", "way out"].allSatisfy { path in isRefused { try VaultFileWrite.write(Data("x".utf8), to: path, in: root, over: .anything, within: 1) } }
    && text(outside.appendingPathComponent("b.md")) == "theirs" && (try! fm.contentsOfDirectory(atPath: outside.path)) == ["b.md"], "a link that leads out: refused, and nothing written there")
check(isRefused { try VaultFolder.refuseLinks(outside.appendingPathComponent("b.md"), in: root) }, "a file that coordination says has moved out: refused")

// /private/tmp and /tmp are one folder, and so are /private/var and /var on the phone: whichever of the two the
// picker, the page and file coordination say, for a file that is there and for one that is not yet.
let long = root.path.hasPrefix("/private/")
let other = URL(fileURLWithPath: long ? String(root.path.dropFirst("/private".count)) : "/private" + root.path, isDirectory: true)
for (picked, says) in [(root, "as picked"), (other, "in the other spelling")] {
    note = fresh()
    for name in ["new.md", "new folder/deeper/new.md", "Cafe\u{301}/e\u{301}.md", "Caf\u{e9}/\u{e9} 2.md"] {
        let said = [VaultFileWrite.Base.nothing, .text("one")].enumerated().map { turn, base in
            refusal { try VaultFileWrite.write(Data((turn == 0 ? "one" : "two").utf8), to: name, in: VaultFolder.root(root.path, chosen: picked), over: base, within: 5) } }
        check(said == ["written", "written"] && text(root.appendingPathComponent(name)) == "two", "\(says): \(name), new and then changed")
    }
    check(!isRefused { for name in ["new.md", "none.md", "none/none.md"] { try VaultFolder.refuseLinks(picked.appendingPathComponent(name), in: root); try VaultFolder.refuseLinks(root.appendingPathComponent(name), in: picked) } }, "\(says): what coordination names is inside")
    try! fm.createSymbolicLink(at: root.appendingPathComponent("way out"), withDestinationURL: outside)
    check(["way out/b.md", "way out/none.md", "way out", "../outside/b.md", "../outside/none.md", "new folder/../../outside/none.md"].allSatisfy { path in isRefused { try VaultFileWrite.write(Data("x".utf8), to: path, in: picked, over: .anything, within: 1) } }
        && ["../outside/b.md", "../outside/none.md", "new folder/../../outside/none.md"].allSatisfy { path in isRefused { try VaultFolder.refuseLinks(picked.appendingPathComponent(path), in: root) } }
        && (try! fm.contentsOfDirectory(atPath: outside.path)) == ["b.md"], "\(says): a link that leads out and .. are refused, there or not")
}
let accented = root.appendingPathComponent("Cafe\u{301} vault", isDirectory: true); try! fm.createDirectory(at: accented, withIntermediateDirectories: true)
check(rooted(root.path + "/Caf\u{e9} vault", accented) != nil, "a chosen folder with an accent, spelled either way")
// This Mac's disk takes both capitals for one name; the phone's does not, and there it is a second file.
put(root.appendingPathComponent("Deep.md"), "theirs")
check(write("x", root.appendingPathComponent("deep.md"), .nothing) == "exists" && text(root.appendingPathComponent("Deep.md")) == "theirs", "other capitals: the file that is there is not written over")
check([nil, root.path].contains(rooted(root.path.uppercased(), root)), "the folder in other capitals: the chosen one or none")

let full = root.appendingPathComponent("full", isDirectory: true), empty = root.appendingPathComponent("empty", isDirectory: true)
for made in [full, empty] { try! fm.createDirectory(at: made, withIntermediateDirectories: true) }
put(full.appendingPathComponent("a.md"), "x"); put(root.appendingPathComponent("one.md"), "x")
if !fm.fileExists(atPath: root.appendingPathComponent("link.md").path) { try! fm.createSymbolicLink(at: root.appendingPathComponent("link.md"), withDestinationURL: outside.appendingPathComponent("b.md")) }
check([full, empty, root.appendingPathComponent("link.md")].allSatisfy { url in isRefused { try VaultFolder.removeFile(url, in: root) } }
    && fm.fileExists(atPath: full.appendingPathComponent("a.md").path) && fm.fileExists(atPath: empty.path) && text(outside.appendingPathComponent("b.md")) == "theirs", "removing for good takes no folder, full or empty, and no link")
check(refusal { try VaultFolder.removeFile(root.appendingPathComponent("one.md"), in: root) } == "written" && refusal { try VaultFolder.removeFile(root.appendingPathComponent("one.md"), in: root) }.contains("NOT_THERE"), "a file goes, and is then not there")

for size in [2_000, 300_000, 3_000_000] {
    note = fresh(); var now = String(repeating: "a", count: size); put(note, now)
    var took: [Double] = []
    for turn in 0..<30 { let next = now.dropLast(2) + String(format: "%02d", turn); let at = Date(); _ = write(String(next), note, .text(now)); took.append(-at.timeIntervalSinceNow * 1000); now = String(next) }
    check(text(note) == now, "\(size / 1000) kB, thirty times: middle \(String(format: "%.1f", took.sorted()[15])) ms, slowest \(String(format: "%.1f", took.max()!)) ms")
}
// Two devices, one note. Versions added by hand stand in for iCloud's: only the system makes a real conflict.
note = fresh(); put(note, "from the phone\n")
let mac = root.appendingPathComponent("mac.md"), late = root.appendingPathComponent("late.md"), odd = root.appendingPathComponent("odd.md")
put(mac, "from the Mac\n"); put(late, "from the iPad\n"); try! Data([0xff, 0xfe, 0x00]).write(to: odd)
check(VaultVersions.beside(note).isEmpty && VaultVersions.beside(root.appendingPathComponent("none.md")).isEmpty, "a note nobody else changed, and one that is not there: no versions")
VaultVersions.unsettled = { url in (NSFileVersion.otherVersionsOfItem(at: url) ?? []).filter { !$0.isResolved } }
_ = try! NSFileVersion.addOfItem(at: note, withContentsOf: mac); _ = try! NSFileVersion.addOfItem(at: note, withContentsOf: odd)
let beside = VaultVersions.beside(note).map(\.text)
check(beside == ["from the Mac\n"], "the other version's words, and none for one that is no text")
check(write("from the Mac\nfrom the phone\n", note, .text("from the phone\n")) == "written" && VaultVersions.beside(note).map(\.text) == beside, "the note is written, and its versions are still there")
_ = try! NSFileVersion.addOfItem(at: note, withContentsOf: late)
let left = try! VaultVersions.settle(note, joined: beside, within: 5)
print("     left to settle:", left, "of", NSFileVersion.otherVersionsOfItem(at: note)?.count ?? -1, "kept by the system")
check(left == 2 && (NSFileVersion.otherVersionsOfItem(at: note)?.count ?? 0) == 3, "only what was joined is settled, not one that came since, and none is removed")
try? NSFileVersion.removeOtherVersionsOfItem(at: note)
try? fm.removeItem(at: root)
print(wrong == 0 ? "All as it should be." : "\(wrong) wrong")
exit(wrong == 0 ? 0 : 1)
