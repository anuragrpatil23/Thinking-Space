// The vault folder the Feed keeps its records under (reading notes, one file per
// day, the theme list), all in its `feed/` subfolder. A module opts in by file
// name: `*.feedFolder.ts` under src/personal_extension/ default-exports how to
// find the folder. Found on disk and asked each time, so no part of the app has
// to be opened first and a changed setting is followed. With none there is no
// folder, and nothing is kept.

type FeedFolderModuleBlock = { default: () => Promise<string | null> }
const modules = import.meta.glob<FeedFolderModuleBlock>('/src/personal_extension/**/*.feedFolder.ts')

export async function feedFolderOrch(): Promise<string | null> {
  const load = Object.values(modules)[0]
  return load ? (await load()).default() : null
}
