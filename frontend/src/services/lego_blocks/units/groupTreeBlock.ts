// Groups that can sit inside one another (the Feed's, the web cards' sites), as one flat
// list in reading order: a group, then the ones inside it.

export interface TreeGroupBlock {
  id: string
  name: string
  parentGroupId?: string | null
}

/** Parents before their children. One whose parent is gone, or that sits in a ring, still shows, at the end. */
export function orderGroupsBlock<G extends TreeGroupBlock>(groups: readonly G[]): G[] {
  const ids = new Set(groups.map(group => group.id))
  const out: G[] = []
  const seen = new Set<string>()
  const add = (group: G) => {
    if (seen.has(group.id)) return
    seen.add(group.id)
    out.push(group)
    groups.filter(child => child.parentGroupId === group.id).forEach(add)
  }
  groups.filter(group => !group.parentGroupId || !ids.has(group.parentGroupId)).forEach(add)
  groups.forEach(add)
  return out
}

/** "News / Science": a group's name after the ones it sits in. */
export function groupPathLabelBlock(groups: readonly TreeGroupBlock[], id: string): string {
  const names: string[] = []
  const seen = new Set<string>()
  let at = groups.find(group => group.id === id)
  while (at && !seen.has(at.id)) {
    seen.add(at.id)
    names.unshift(at.name)
    const parent: string | null | undefined = at.parentGroupId
    at = parent ? groups.find(group => group.id === parent) : undefined
  }
  return names.join(' / ')
}
