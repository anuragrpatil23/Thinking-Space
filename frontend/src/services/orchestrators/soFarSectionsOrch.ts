// So Far's sections and lines of one project, without its sessions: what a tab
// needs to put its own things where they belong in So Far.
import { lineResolverBlock, listSectionRecordsBlock, listUndertakingFilesBlock } from '@/services/lego_blocks/integrations/aiActivityUndertakingStoreBlock'
import { listSessionProjectsBlock } from '@/services/lego_blocks/integrations/aiActivitySessionDigestStoreBlock'
import { loadProjectRegistryBlock } from '@/services/lego_blocks/integrations/projectRegistryLoaderBlock'
import { sectionTopicOrch } from '@/services/orchestrators/sessionFilingOrch'
import { projectLabelBlock, readCachedProjectAliasesBlock, resolveProjectByAliasBlock } from '@/services/lego_blocks/units/projectRegistryBlock'

export interface SoFarSectionsBlock {
  /** In So Far's order. */
  sections: Array<{ key: string; title: string; /** Those that stand here while no line has them, as a line has them. */ topics: string[] }>
  /** `topics` as the line's file has them: `#148 Its title`. A line that was merged has the section of the one that took it in. */
  lines: Array<{ key: string; section: string; topics: string[] }>
}

const slug = (name: string): string => name.trim().toLowerCase().replace(/[\s_]+/g, '-')

/** By its key, its name or another name it goes by, whatever the capitals. */
async function projectIdOf(project: string): Promise<string | null> {
  const [ids] = await Promise.all([listSessionProjectsBlock(), loadProjectRegistryBlock()])
  const wanted = slug(project)
  const id = ids.find(entry => slug(entry) === wanted) ?? ids.find(entry => slug(projectLabelBlock(entry)) === wanted) ?? resolveProjectByAliasBlock(project, readCachedProjectAliasesBlock())
  return id ?? null
}

/** `project` as `projectIdOf` takes it. Null when So Far has no sections for it. */
export async function readSoFarSectionsOrch(project: string): Promise<SoFarSectionsBlock | null> {
  const id = await projectIdOf(project)
  if (!id) return null
  const [sections, files] = await Promise.all([listSectionRecordsBlock(id), listUndertakingFilesBlock(id)])
  if (sections.length === 0) return null
  const resolve = lineResolverBlock(files)
  const byKey = new Map(files.map(file => [file.key, file]))
  return {
    sections: sections.map(({ key, title, topics }) => ({ key, title, topics: topics ?? [] })),
    lines: files.map(({ key, topics }) => ({ key, section: byKey.get(resolve(key) ?? key)?.section ?? '', topics: topics ?? [] })),
  }
}

/** Put a topic a tab keeps under a section, in place of the one it was under; null for none. A line it is under has the word before this. */
export async function putTopicInSectionOrch({ project, section, topic }: { project: string; section: string | null; topic: { number: number; title: string } }): Promise<void> {
  const id = await projectIdOf(project)
  if (!id) throw new Error(`So Far has no project ${project}.`)
  await sectionTopicOrch(topic, section === null ? null : { projectId: id, section })
}
