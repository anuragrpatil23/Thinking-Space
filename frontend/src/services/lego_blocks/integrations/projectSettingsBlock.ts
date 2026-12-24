// The projects, kept in the vault: `projects.<key>.<field>`, and adding or removing one.
import * as path from 'node:path'
import { randomUUID } from 'node:crypto'
import { atomicWriteFileBlock } from '../../../../electron/src/lego_blocks/atomicWriteBlock'
import { checkSettingValueBlock, textKindBlock, wordListKindBlock, type SettingKindBlock } from '../../../../electron/src/lego_blocks/settingValueBlock'
import { explainProjectKeyIssueBlock, normalizeProjectRootBlock, normalizeProjectsFileBlock, projectsFileToWriteBlock, relativizeProjectRootBlock, type ProjectBlock } from '../units/projectBlock'
import { PROJECT_KINDS_BLOCK } from '../units/projectKindBlock'
import { renderProjectsMarkdownBlock } from '../units/projectRegistryBlock'
import { COLOUR_KIND_BLOCK, checkRecordBlock, readJsonFileBlock, writeJsonFileBlock, type FileSettingBlock } from './settingFileBlock'

export function createProjectSettingsBlock(vaultRoot: string) {
  const vaultFile = (relative: string) => path.join(vaultRoot, relative)
  const projectsFile = vaultFile('.thinking-space/projects.json')
  function projects(): ProjectBlock[] {
    const found = readJsonFileBlock(projectsFile)
    if (found === null) return []
    const kept = normalizeProjectsFileBlock(found)
    // The app would drop what it does not understand at its next save; this must not.
    if (!kept || kept.projects.length !== (found as { projects: unknown[] }).projects.length) throw new Error(`${projectsFile} holds projects this version does not understand, so nothing was changed.`)
    return kept.projects
  }
  async function saveProjects(next: ProjectBlock[]) {
    await writeJsonFileBlock(projectsFile, projectsFileToWriteBlock(readJsonFileBlock(projectsFile), next))
    await atomicWriteFileBlock(vaultFile('.thinking-space/projects.md'), renderProjectsMarkdownBlock(next))
  }
  const projectCalled = (name: string) => projects().find(project => project.key === name || project.uuid === name)
  const words = (max: number) => textKindBlock(`words, up to ${max} letters`, max)
  const PROJECT_FIELDS: Record<string, { key: keyof ProjectBlock; label: string; kind: SettingKindBlock }> = {
    name: { key: 'name', label: 'Name', kind: textKindBlock('a name', 200, /\S/) },
    mission: { key: 'mission', label: 'Mission', kind: words(4000) },
    description: { key: 'description', label: 'Description', kind: words(8000) },
    folders: { key: 'roots', label: 'Folders', kind: wordListKindBlock('folders, inside the vault or full paths', folder => relativizeProjectRootBlock(normalizeProjectRootBlock(folder), vaultRoot) || (() => { throw new Error('The whole vault cannot be one project\'s folder.') })()) },
    aliases: { key: 'aliases', label: 'Also known as', kind: wordListKindBlock('names') },
    group: { key: 'group', label: 'Group', kind: words(200) },
    colour: { key: 'color', label: 'Colour', kind: COLOUR_KIND_BLOCK },
    kind: { key: 'kind', label: 'Kind of work', kind: { type: 'choice', values: ['', ...PROJECT_KINDS_BLOCK] } },
  }
  function projectSetting(called: string, field: string): FileSettingBlock | null {
    const known = Object.prototype.hasOwnProperty.call(PROJECT_FIELDS, field) ? PROJECT_FIELDS[field] : undefined
    if (!known) return null
    const find = () => { const project = projectCalled(called); if (!project) throw new Error(`There is no project "${called}". Its key is the first word of each line in: thinkspc settings list projects.`); return project }
    return {
      name: `projects.${called}.${field}`, page: 'projects', label: known.label, kind: known.kind, file: projectsFile,
      read: () => find()[known.key],
      write: async (value) => { const { uuid } = find(); await saveProjects(projects().map(project => (project.uuid === uuid ? { ...project, [known.key]: value } : project))) },
    }
  }
  const newProjectSays = 'JSON {"name","key"?,"mission"?,"description"?,"folders"?,"aliases"?,"group"?,"colour"?,"kind"?}'
  const projectActions: FileSettingBlock[] = [
    {
      name: 'projects.new', page: 'projects', label: 'New project', file: projectsFile,
      kind: {
        type: 'json',
        says: newProjectSays,
        check: (value) => {
          const given = checkRecordBlock(value, 'project')
          const { key, ...fields } = given
          const project: Record<string, unknown> = { uuid: '', key: '', name: '', mission: '', description: '', roots: [], group: '', aliases: [], color: '', kind: '' }
          for (const [field, asked] of Object.entries(fields)) {
            const known = Object.prototype.hasOwnProperty.call(PROJECT_FIELDS, field) ? PROJECT_FIELDS[field] : undefined
            if (!known) throw new Error(`A project has no ${field}. It takes ${newProjectSays}.`)
            project[known.key] = checkSettingValueBlock(known.kind, asked)
          }
          if (!project.name) throw new Error('A project needs a name.')
          project.key = key ?? project.name
          const issue = explainProjectKeyIssueBlock(project.key as string, new Set(projects().map(one => one.key)))
          if (issue) throw new Error(`"${String(project.key)}" cannot be its key (${issue}): the key names its folders and never changes. Give another with "key".`)
          return project
        },
      },
      write: async (value) => { await saveProjects([...projects(), { ...(value as ProjectBlock), uuid: randomUUID() }]) },
    },
    {
      name: 'projects.remove', page: 'projects', label: 'New project', file: projectsFile,
      kind: textKindBlock('a project\'s key. Its files stay', 200, /\S/),
      write: async (value) => {
        const gone = projectCalled(value as string)
        if (!gone) throw new Error(`There is no project "${String(value)}".`)
        await saveProjects(projects().filter(project => project.uuid !== gone.uuid))
      },
    },
  ]

  return { keys: () => projects().map(project => project.key || project.uuid), fields: Object.keys(PROJECT_FIELDS), setting: projectSetting, actions: projectActions }
}
