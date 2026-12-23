// So Far's sections and lines of one project, without its sessions: what a tab
// needs to put its own things where they belong in So Far.
import { lineResolverBlock, listSectionsBlock, listUndertakingFilesBlock } from '@/services/lego_blocks/integrations/aiActivityUndertakingStoreBlock'
import { listSessionProjectsBlock } from '@/services/lego_blocks/integrations/aiActivitySessionDigestStoreBlock'
import { loadProjectRegistryBlock } from '@/services/lego_blocks/integrations/projectRegistryLoaderBlock'
import { projectLabelBlock, readCachedProjectAliasesBlock, resolveProjectByAliasBlock } from '@/services/lego_blocks/units/projectRegistryBlock'

export interface SoFarSectionsBlock {
  /** In So Far's order. */
  sections: Array<{ key: string; title: string }>
  /** `topics` as the line's file has them: `#148 Its title`. A line that was merged has the section of the one that took it in. */
  lines: Array<{ key: string; section: string; topics: string[] }>
}

const slug = (name: string): string => name.trim().toLowerCase().replace(/[\s_]+/g, '-')

/** `project`: its key, its name or another name it goes by, whatever the capitals. Null when So Far has no sections for it. */
export async function readSoFarSectionsOrch(project: string): Promise<SoFarSectionsBlock | null> {
  const [ids] = await Promise.all([listSessionProjectsBlock(), loadProjectRegistryBlock()])
  const wanted = slug(project)
  const id = ids.find(entry => slug(entry) === wanted) ?? ids.find(entry => slug(projectLabelBlock(entry)) === wanted) ?? resolveProjectByAliasBlock(project, readCachedProjectAliasesBlock())
  if (!id) return null
  const [sections, files] = await Promise.all([listSectionsBlock(id), listUndertakingFilesBlock(id)])
  if (sections.length === 0) return null
  const resolve = lineResolverBlock(files)
  const byKey = new Map(files.map(file => [file.key, file]))
  return {
    sections: sections.map(({ key, title }) => ({ key, title })),
    lines: files.map(({ key, topics }) => ({ key, section: byKey.get(resolve(key) ?? key)?.section ?? '', topics: topics ?? [] })),
  }
}
