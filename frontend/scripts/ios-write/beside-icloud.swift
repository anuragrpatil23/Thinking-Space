// The Mac's half of a try with a real iPhone, on made-up notes in a folder made for it, which iCloud carries:
//
//   xcrun swift scripts/ios-write/beside-icloud.swift FOLDER start    makes the notes; FOLDER has to be empty
//   … FOLDER write     for a minute, a line into the first note every four seconds, as the Mac app writes
//   … FOLDER apart     one change in the second note, while the iPhone is offline
//   … FOLDER check     where every line of both is now, also in the versions iCloud put aside
//
// It writes only the files it made, in FOLDER, and refuses a folder without its own mark.
import Foundation

let fm = FileManager.default
func stop(_ says: String) -> Never { print(says); exit(2) }
let args = Array(CommandLine.arguments.dropFirst())
guard args.count == 2 else { stop("beside-icloud.swift FOLDER start|write|apart|check") }
let folder = URL(fileURLWithPath: args[0], isDirectory: true).standardizedFileURL
let mark = folder.appendingPathComponent("made up for a try.txt")
let first = folder.appendingPathComponent("1 Together.md"), second = folder.appendingPathComponent("2 Apart.md")
var isFolder: ObjCBool = false
guard fm.fileExists(atPath: folder.path, isDirectory: &isFolder), isFolder.boolValue else { stop("There is no such folder: \(folder.path)") }

/// As the Mac app does it: whole beside the file, then one rename over it.
func write(_ text: String, _ url: URL) {
    let made = folder.appendingPathComponent(".\(url.lastPathComponent).thinkspc-tmp-\(getpid())-1-try")
    try! Data(text.utf8).write(to: made)
    guard rename(made.path, url.path) == 0 else { stop("could not write \(url.lastPathComponent)") }
}
func read(_ url: URL) -> String { (try? String(contentsOf: url, encoding: .utf8)) ?? "" }
func note(_ title: String, _ body: String) -> String { "---\ntitle: \"\(title)\"\n---\n# \(title)\n\n\(body)\n" }

if args[1] == "start" {
    let there = try! fm.contentsOfDirectory(atPath: folder.path).filter { $0 != ".DS_Store" }
    guard there.isEmpty else { stop("The folder is not empty, so nothing was written: \(there.prefix(5).joined(separator: ", "))") }
    try! Data("Made-up notes for a try. The whole folder can be deleted afterwards.\n".utf8).write(to: mark)
    write(note("Together", "From the Mac:\n\nFrom the iPhone:\n"), first)
    write(note("Apart", "This line is changed on both.\n"), second)
    print("Two notes made. Wait until the iPhone shows them.")
    exit(0)
}
guard fm.fileExists(atPath: mark.path) else { stop("Not a folder this script made: nothing was touched.") }

switch args[1] {
case "write":
    for n in 1...15 {
        let now = read(first)
        guard now.contains("From the iPhone:") else { print("line \(n) skipped: the note cannot be read now"); Thread.sleep(forTimeInterval: 4); continue }
        write(now.replacingOccurrences(of: "\nFrom the iPhone:", with: "Mac line \(n).\n\nFrom the iPhone:", options: [], range: now.range(of: "\nFrom the iPhone:")), first)
        print("Mac line \(n)")
        Thread.sleep(forTimeInterval: 4)
    }
case "apart":
    write(read(second).replacingOccurrences(of: "This line is changed on both.", with: "The Mac's words for this line."), second)
    print("The second note is changed on the Mac.")
case "check":
    var places: [(String, String)] = []
    let all = fm.enumerator(at: folder, includingPropertiesForKeys: nil)!
    for case let url as URL in all where url.pathExtension == "md" || url.lastPathComponent.contains(".thinkspc-tmp-") {
        let name = String(url.standardizedFileURL.path.dropFirst(folder.path.count + 1))
        places.append((name, read(url)))
        for version in NSFileVersion.otherVersionsOfItem(at: url) ?? [] {
            places.append(("\(name), a version iCloud put aside\(version.isConflict ? " as a conflict" : "")", read(version.url)))
        }
    }
    func whereIs(_ words: String) {
        let found = places.filter { $0.1.contains(words) }.map(\.0)
        print(found.isEmpty ? "LOST  \(words)" : "ok    \(words)  ->  \(found.first!)\(found.count > 1 ? " and \(found.count - 1) more" : "")")
    }
    for n in 1...15 { whereIs("Mac line \(n).") }
    for n in 1...5 { whereIs("phone \(["one", "two", "three", "four", "five"][n - 1])") }
    whereIs("The Mac's words for this line."); whereIs("phone apart")
    print("\nEvery place with a text:"); places.forEach { print("  \($0.0): \($0.1.count) characters") }
default: stop("start, write, apart or check")
}
