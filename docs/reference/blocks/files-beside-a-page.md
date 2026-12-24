# Files beside an HTML page

Part of the [key blocks reference](README.md). **Open when:** a vault HTML page (a drawing, an interactive page) has to load a file that lies beside it, or such a load fails on one device and not on another.

The rules and every limit: [windows.md](../../contracts/security/windows.md), "Outside Electron, a vault HTML page is given the files beside it by message". For authors: the skill `frontend/src/skills/drawings/SKILL.md`, "Loading files beside a drawing".

**One way to ask, everywhere:** `fetch('./atlas.body.js')`, the same folder or below.

| Where | Who answers |
|---|---|
| desktop | the page has a real address, and main serves its folder (`vaultHtmlPageBlock.ts`) |
| web, iPhone, iPad | the page is a frame with no address; a script in the shown copy passes the path to the app |
| the static Pages build | nobody: its policy (`PAGES_CSP`) allows no inline script and the frame inherits it, so no script of any vault page runs there, and a drawing shows only its plain HTML (seen 2026-12-24) |

What else a page in a frame reaches: in the static Pages build it inherits the app's `connect-src 'self' data: blob:`, so nothing on the computer or the internet, and that is not loosened for drawings. The iPhone and iPad app, and a web build without that policy, let its scripts use the network.

The pieces, for the frame:

- `useFrameSiblingFilesBlock` (used by `LiveHtmlPageBlock`) puts the script in, listens, and holds the frame's ref.
- `frameSiblingFilesBlock` has the script (`withFrameSiblingFetchBlock`), the check of a path and the limits. No disk.
- `frameSiblingReaderBlock` reads through the open `VaultFS` and counts the limits, one count for each showing of a page.

Why it is so:

- **Only `fetch` is taken.** A `src`, a CSS `url()`, `import()`, `XMLHttpRequest` and a worker's own `fetch` are loaded by the browser, which has no address to start from.
- **The script goes right after the doctype,** not after `<head>`: the parser makes the head around it, and no text in a comment can be taken for the place. It removes itself, so the page's own scripts find the document as written.
- **It keeps to eight questions at a time by itself.** A page that asks for a hundred files never meets the limit; only a page that goes around the script does.
- **Every question has its own port.** An answer posted to the frame's window could reach a site the frame has gone to since.
- **A link is found by what does not fit.** No vault reader says "this is a link". Chrome neither lists nor opens one; the iPhone lists one as a file, gives the link's own size and reads its target. So a folder must be listed as a folder, and the size must match.
- **The desktop is a little wider:** it serves names with a leading dot and files of any size. A page should not count on it.

Seen working 2026-12-24: headless Chrome, and the real app in the iPhone Simulator (iOS 27) on a vault in its Documents, 19 MB file and links included. How to look again: [look-in-the-iphone-simulator.md](../../workflows/look-in-the-iphone-simulator.md).
