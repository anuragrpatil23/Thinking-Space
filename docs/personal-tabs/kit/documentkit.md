# DocumentKit: notes, handwriting, PDFs and spreadsheets

Showing, writing, marking and reading documents, and giving one back. Keeping the files themselves (an inbox, filing, the Trash) is [DataKit](datakit.md#files-of-any-kind).

Everything on this page comes from DocumentKit: `import { MarkdownTextBlock } from '@/components/kit/DocumentKit'`. The other kits, and which piece answers which need: [the map](../KIT.md).

## Notes and their text

| Piece | Use it when | Not for |
|---|---|---|
| `MarkdownTextBlock` | A note, or an AI's whole answer, as a page to read: paragraphs, lists, quotes, tables, code, links. Set the type size on a wrapper. For text from an untrusted page, `linkFor` decides every link and raw HTML is skipped. | A line or two inside a card: `LightMarkdownTextBlock`. Editing. |
| `LightMarkdownTextBlock` | A line or two inside a card or a row, every line break as typed, light enough for hundreds of them: bold, italic, ~~struck~~, `code`, bullets and headings, everything else as typed. `tone="inherit"` keeps bold in the text's own colour. | Tables, links, a whole answer: `MarkdownTextBlock`. |
| `markdownTableComponentsBlock` | You render markdown yourself (a page with its own headings or links) and its tables should look like the app's: spread it into react-markdown's `components`. `look` is `lines` (in running text) or `panel` (in a hairline frame); `size`; `className` for margins. `MarkdownTableBlock` is the box and table alone, for drawing one kind of table another way. | Rows you hold as data: `DataTableBlock`. |
| `InlineEditorBlock` | Typing in place, with no label: a note on a number, a cell, the words in a box on a board. Writes like New Note (same gliding caret, selection, dimmed `**` marks, undo) in the page's own type. `onCommit` on Enter, `onCancel` on Esc, `onBlur` for "click away saves"; `multiline` + `submitOn`; `surface="field"` for a quiet well in a popover. Call `preloadInlineEditorBlock()` on the gesture that opens it (right-click, hover, double-click). `InlineEditorBlockHandle` gives `focus()`; `InlineEditorBlockProps` lists the rest. Every text box in the app should be this; do not style a `<textarea>`. | — |
| `useReadVaultFileBlock` | Returns `readFile(path)`, which opens a vault file in a sheet over your page, to read or change. Closing it leaves the person where they were, so it is the one for a quick look. To have them write in it: `readFile(path, { mode: 'edit', writing: true, onSaved: reload })` (`ReadVaultFileOptionsBlock`). `mode: 'edit'` opens it ready to type in, `writing` on New Note's writing page, and `onSaved` is called after each save of that file, not of one opened from it. | A page that follows its files by itself needs no `onSaved`: `useTabLoadBlock` with `watch`. |
| `useOpenVaultFileBlock` | Returns `openFile(path)`, which leaves your tab and opens a vault file in the Explorer. Every record has a `path`. | — |

## Marking words, writing by hand

| Piece | Use it when | Not for |
|---|---|---|
| `MarkableTextBlock` | The person marks passages of a plain text as one thing or another: a transcript's themes, a contract's risks. Selecting words opens a small menu of `choices` (`TextMarkChoiceBlock[]`: `key, label, tone`); `onMark(passage, key)` gives their `start`, `end` and `text`. `marks` (`TextMarkBlock[]`: `id, start, end, tone, label`, and `look: 'proposed'` for a broken line under words nobody has agreed to yet) are drawn over the text and may overlap. `onOpenMark`, `activeMark`. One block of text each: a passage does not run from one into the next. | Highlighting a note, an article or a PDF: the app does that by itself, in its own store. Markdown: the text is shown exactly as given. |
| `findTextPassageBlock` | Where a passage kept by its words is in the text now: `findTextPassageBlock(text, passage, near)` → a `TextRangeBlock` (`start`, `end`) or `null`. Keep a mark as its words and where it was, never as positions alone: the text may be edited in the app or in Obsidian. On `null`, say it is not found; do not delete the mark. | — |
| `nearestTextBlock` | A guess at which of a few things a text is about, by the words it shares with what is already under each: `nearestTextBlock(text, choices)` with `NearestTextChoiceBlock`s (`id, title, texts`) → an `id`, or `null` when it is not clear. No AI. Show it as a guess the person can change. | — |
| `InkSheetBlock` | A ruled sheet to write on by hand, belonging to something of the tab's own (one attempt at a question, a signature, a sketch of a plan). `strokes` (`InkSheetStrokeBlock[]`) and `onChange` with the whole new list after each stroke; without `onChange` it is only read. The Pencil and the mouse write; a finger scrolls, until the person taps the hand. It grows as it fills, and reads the same at any width. | Writing on a PDF's page: `TabPdfViewBlock` does that. |
| `joinInkFencedBlock`, `splitInkFencedBlock` | Keeping that ink in a record's own note: `body: joinInkFencedBlock(text, strokes)` when saving, `splitInkFencedBlock(record.body)` → `{ body, strokes }` when showing. | — |

## Reading PDFs, spreadsheets and zips

Reading is desktop only (`canReadTabDocumentsOrch()` says whether it can here). The desktop app reads each file in a sandboxed window with no network; a tab gets plain data back. A `source` is `{ path }` (vault-relative, inside the tab's own `personal-tabs/<id>` or a folder in its `dataFolders`) or `{ bytes }` (a file taken out of a zip). With `{ passwords: 'saved' }` a protected file is tried with no password, then with each password the tab saved; the answer's `openedWith` is `'none'` or `{ label }` (a `TabDocumentOpenedWithBlock`), never a password. Types: `TabDocumentSourceBlock`, `TabDocumentOptionsBlock`.

To bring in files a person already has (statements, receipts, exports), copy `starter-statements`: it takes a spreadsheet, a zip or a PDF, keeps nothing twice, and a file that cannot be read says why and stops no other.

| Piece | What it does |
|---|---|
| `readTabPdfTextOrch` | `readTabPdfTextOrch(tabId, source, options?)` → a `PdfTextPagesBlock`: `{ pages: [{ width, height, items }], openedWith }`. Each item (`PdfTextItemBlock`) is `{ text, x, y, width, height, fontName }`, raw from pdf.js in page order (nothing merged or reordered, no OCR), in PDF points with `y` from the top as pdfplumber's `top`. Rebuild rows and columns from the positions. |
| `readTabSheetOrch` | `readTabSheetOrch(tabId, source, options?)` → a `SheetRowsBlock`: `{ sheets: [{ name, rows }], openedWith }`. Cells (`SheetCellBlock`) as stored: a number is a number, a date is `"YYYY-MM-DD"`, empty is `null`, a merged block's value is in its top-left cell. Rows start at A1, as openpyxl and xlrd count. Reads `.xlsx` (encrypted too), `.xls` and CSV (every cell text). |
| `readTabZipOrch` | `readTabZipOrch(tabId, path, options?)` → `[{ name, bytes }]`; give `{ bytes }` in place of the path for a zip just downloaded. Unpacked in memory; nothing is written. Pass a member's `bytes` to the readers above. |
| `TabPdfViewBlock` | The app's own PDF reader in a pane: `<TabPdfViewBlock tab={TAB_ID} path="Money/notes/a.pdf" />`, the real pages with zoom and marks, as Explorer opens them. A protected PDF opens with the saved document passwords, unlocked by the desktop app; it says which label opened it, or that none does. Only a file in one of the tab's folders. `page` (from 1) opens it there, and going to another is giving it another. Give it a sized parent. The Pencil writes on its pages: one layer per page, kept with the app's highlights. For writing that belongs to one of the tab's own things, use `InkSheetBlock`. Not for reading the text: that is `readTabPdfTextOrch`. |
| `DocumentError` | What the readers throw, to catch: an `Error` with `problem` (a `DocumentProblemKindBlock`): `'needs-password'` (none of the saved passwords opens it), `'unreadable'` (damaged), `'not-pdf'`, `'not-sheet'`, `'not-zip'`, `'too-large'`, `'not-desktop'`, `'outside-tab'`. Its `message` is in words the person can read. Older name: `DocumentProblemBlock`, the same class. |
| `useTabDocumentPasswordsBlock` | `{ available, labels, add, remove, reload }` (a `UseTabDocumentPasswordsBlock`): the tab's document passwords, kept encrypted by the desktop app, never in the vault. The page sees labels only. `add(label, value, { path })` saves only if the password opens that protected file; a file inside a zip cannot be tried, so leave the path out and read it again. Type it in a `PasswordInputBlock`. |
| `importTabDocumentPasswordsOrch` | `importTabDocumentPasswordsOrch(tabId, sheetPath, { label, value })` → `{ added, skipped }`: brings passwords in once from a spreadsheet the person keeps them in, naming the two columns' headers. The desktop app reads the sheet, so the values never reach the page; a label already saved is skipped. *Not yet proven: no tab here uses it.* |

## Giving the person a file

| Piece | What it does |
|---|---|
| `saveTabWorkbookOrch` | `saveTabWorkbookOrch(tabId, folder, 'Performance', sheets)` → a `TabSavedFileBlock`: an .xlsx in one of the tab's folders, never over another file. Each sheet (`TabWorkbookSheetBlock`) has a `name`, `columns` (`TabWorkbookColumnBlock`: `header`, `kind` `'date'` for a `YYYY-MM-DD` value kept as a real Excel date shown as `dateFormat` (default `dd/mm/yyyy`), `'number'` shown as `numberFormat` (default `#,##0.00`) or `grouping: 'indian'` for 12,34,567.89 on every computer, `width`), `rows` of `TabWorkbookCellBlock`s (`null` is an empty cell), and `freeze: { rows: 1, columns: 1 }` to keep the header row and first column in view. Without `grouping`, Excel groups thousands as the opening computer says. Older way to say Indian grouping: `numberFormat: TAB_WORKBOOK_INDIAN_NUMBER_FORMAT_BLOCK`. Made in the page, desktop or web. |
| `toTabCsvOrch` | Rows as CSV text. |
| `downloadTabTextFileOrch` | Saves text as a file in the person's downloads. |
