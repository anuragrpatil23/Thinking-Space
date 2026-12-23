// What an example tab brings with it: whom it is for, and the made-up files it is tried on.
// The gallery in Settings shows the first; `Try it` writes the second (exampleTabsOrch.ts).

/** One made-up file, at its place inside the example's folder. */
export type ExampleFileBlock =
  /** A note: its fields, then its text. */
  | { path: string; fields: Record<string, string | number | boolean | string[] | null | undefined>; body?: string }
  /** A log: its columns, then its rows. An `id` column is added in front. */
  | { path: string; columns: string[]; rows: Array<Array<string | number | null | undefined>> }
  | { path: string; bytes: Uint8Array }

/** Makes the files. `today` is a YYYY-MM-DD day: dates are written around it, so an example never looks old. */
export type ExampleFilesBlock = (today: string) => ExampleFileBlock[]

export interface ExampleTabBlock {
  /** One line on whom it is for and what it does for them, for its card. */
  who: string
  /** What it uses, each named and explained in a sentence, so its card shows what a tab can do. */
  uses: Array<{ what: string; how: string }>
  /** The vault folder its files go in: always inside `Example-tabs/`, so whose they are is plain. */
  folder: string
  /** `() => import('./exampleFilesBlock')`: a file whose default export makes the files. */
  files: () => Promise<{ default: ExampleFilesBlock }>
}
