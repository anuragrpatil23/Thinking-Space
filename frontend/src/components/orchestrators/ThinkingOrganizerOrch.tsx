import { useCallback, useEffect, useMemo, useState } from 'react'
import { BookText, FolderTree, LayoutDashboard, List, Network, Plus } from 'lucide-react'
import UndertakingIndexBlock from '@/components/lego_blocks/integrations/UndertakingIndexBlock'
import UndertakingDagBlock from '@/components/lego_blocks/integrations/UndertakingDagBlock'
import UndertakingDetailDrawerBlock from '@/components/lego_blocks/integrations/UndertakingDetailDrawerBlock'
import TaskDetailDrawerBlock from '@/components/lego_blocks/integrations/TaskDetailDrawerBlock'
import { useSearchParams } from 'react-router-dom'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { WorkspaceSegmentedBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import {
  STORAGE_KEYS,
  setJsonStorageItem,
  setStorageItem,
} from '@/services/orchestrators/storageOrch'
import { organizerSidebarChromeBlock } from '@/services/lego_blocks/units/organizerSidebarChromeBlock'
import { loadProjectRegistryBlock } from '@/services/lego_blocks/integrations/projectRegistryLoaderBlock'
import { PROJECTS_CHANGE_EVENT_BLOCK } from '@/services/lego_blocks/integrations/projectsStorageBlock'
import { readCachedProjectMissionsBlock } from '@/services/lego_blocks/units/projectRegistryBlock'
import BacklogOrch, {
  ORGANIZER_OPEN_CREATE_PROJECT_EVENT,
  ORGANIZER_PROJECTS_UPDATED_EVENT,
  type OrganizerProjectsUpdatedDetail,
} from '@/components/orchestrators/BacklogOrch'
import { useOrganizerProjectsBlock } from '@/components/lego_blocks/hooks/shared/useOrganizerProjectsBlock'
import { cn } from '@/lib/utils'
import { useWorkspaceShellBlock } from '@/components/lego_blocks/hooks/useWorkspaceShellBlock'
import { WorkspaceShellBlock } from '@/components/lego_blocks/integrations/WorkspaceShellBlock'
import { WorkspaceSidebarBlock } from '@/components/lego_blocks/units/ui/WorkspaceSidebarBlock'
import { normalizeVaultRelPathBlock } from '@/services/lego_blocks/units/vaultRelPathBlock'

const PROJECT_ROOT_QUERY_PARAM = 'projectRoot'

const ORGANIZER_SIDEBAR_COLLAPSED_KEY = 'organizer_sidebar_collapsed'
const ORGANIZER_PRIMARY_VIEW_KEY = 'organizer_primary_view'

// The org tab's top-level view. 'index' is the Thinking Organizer index (the
// new primary); 'list'/'canvas' are the existing backlog sub-views, kept during
// the transition off the work-item model.
type OrgView = 'index' | 'lineage' | 'list' | 'canvas'
function parseOrgView(value: string | null): OrgView {
  // 'queue' was briefly a view here. Anyone whose last session left it stored
  // lands on the index rather than on a blank fifth state — the queue is now
  // the chrome badge, not a place you navigate to.
  return value === 'index' || value === 'lineage' || value === 'list' || value === 'canvas'
    ? value
    : 'index'
}

interface ThinkingOrganizerOrchProps {
  active?: boolean
}

export default function ThinkingOrganizerOrch({ active = true }: ThinkingOrganizerOrchProps) {
  const [searchParams, setSearchParams] = useSearchParams()

  // On the iPhone the projects are the page you land on; tapping one pushes into it.
  const shell = useWorkspaceShellBlock({
    route: '/thinking-organizer',
    chrome: organizerSidebarChromeBlock,
    label: 'Organizer',
    collapsedStorageKey: ORGANIZER_SIDEBAR_COLLAPSED_KEY,
    // The organizer stays mounted while another tab is in front.
    releaseChromeOnUnmount: false,
    active,
  })
  const { phoneListMode, select } = shell
  const [orgView, setOrgViewState] = useState<OrgView>(() => {
    if (typeof window === 'undefined') return 'index'
    return parseOrgView(window.localStorage.getItem(ORGANIZER_PRIMARY_VIEW_KEY))
  })
  const setOrgView = useCallback((next: OrgView) => {
    setOrgViewState(next)
    setOpenUndertaking(null)
    if (typeof window !== 'undefined') window.localStorage.setItem(ORGANIZER_PRIMARY_VIEW_KEY, next)
    // Keep the backlog's own persisted sub-view in sync for list/canvas, so the
    // existing BacklogOrch reads the same choice.
    if (next === 'list' || next === 'canvas') {
      setStorageItem(STORAGE_KEYS.thinkingOrganizerBacklogView, next)
    }
  }, [])

  // Project context
  const [projectEntries, setProjectEntries] = useOrganizerProjectsBlock()
  const projectRoot = normalizeVaultRelPathBlock(searchParams.get(PROJECT_ROOT_QUERY_PARAM) ?? '')
  // The ai-activity project id the index/lineage views key on. Discovery reads
  // it from the project registry, where it *is* the key — the folder name and
  // the id are allowed to differ (`lifeblood_systems/thinkingspace.ai` files its
  // chains under `Thinking-Space`), so guessing from the basename asked the
  // index for a project that does not exist. No fallback: an unregistered root
  // has no id to guess at, and the index would return nothing for the guess
  // anyway, but silently — as an empty project rather than an unknown one.
  const aiProjectId = useMemo(() => {
    if (!projectRoot) return null
    const entry = projectEntries.find(project => normalizeVaultRelPathBlock(project.root) === projectRoot)
    return entry?.aiProjectId?.trim() || null
  }, [projectEntries, projectRoot])
  // Which undertaking's detail page is open (null = the list/lineage view). The
  // index and lineage both drill into the same page.
  const [openUndertaking, setOpenUndertaking] = useState<string | null>(null)
  // The two drawers are one slot: a task's drawer links to the doing that fed
  // on it and back, so opening one has to close the other or they stack.
  const [openTask, setOpenTask] = useState<string | null>(null)
  const openUndertakingDrawer = useCallback((key: string) => {
    setOpenTask(null)
    setOpenUndertaking(key)
  }, [])
  const openTaskDrawer = useCallback((key: string) => {
    setOpenUndertaking(null)
    setOpenTask(key)
  }, [])

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<OrganizerProjectsUpdatedDetail>).detail
      if (detail?.projects) setProjectEntries(detail.projects)
    }
    window.addEventListener(ORGANIZER_PROJECTS_UPDATED_EVENT, handler)
    return () => window.removeEventListener(ORGANIZER_PROJECTS_UPDATED_EVENT, handler)
  }, [])

  const selectProject = useCallback((root: string) => select(() => {
    const normalized = normalizeVaultRelPathBlock(root)
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      if (normalized) next.set(PROJECT_ROOT_QUERY_PARAM, normalized)
      else next.delete(PROJECT_ROOT_QUERY_PARAM)
      return next
    }, { replace: true })
    setJsonStorageItem(
      STORAGE_KEYS.thinkingOrganizerSelectedProjectRoot,
      normalized ? normalized.split('/') : [],
    )
  }), [select, setSearchParams])


  useEffect(() => {
    // A different project's undertaking must not stay open across a switch.
    setOpenUndertaking(null)
  }, [projectRoot])

  // Name and mission both come from the project registry, keyed on the same id
  // the index is keyed on. Discovery already resolved the display name; the
  // mission is warmed into the registry cache beside it. Neither is read from
  // `organizer-ui-state.json` any more — that file held a second copy that
  // drifted from the one Settings edits.
  const projectName = projectEntries.find(p => normalizeVaultRelPathBlock(p.root) === projectRoot)?.name
    || (projectRoot ? (projectRoot.split('/').pop() ?? projectRoot) : '')
  // Local state, not a straight cache read: the registry cache is module-level,
  // so nothing re-renders when it is rewarmed. Rewarmed on the projects-changed
  // event because the edit now happens in Settings, in a tab that leaves this
  // one mounted — without it the header would show the old mission until the
  // next project switch.
  const [missionStatement, setMissionStatement] = useState('')
  useEffect(() => {
    if (!aiProjectId) { setMissionStatement(''); return }
    let cancelled = false
    const refresh = () => {
      void loadProjectRegistryBlock().then(() => {
        if (!cancelled) setMissionStatement(readCachedProjectMissionsBlock()[aiProjectId] ?? '')
      })
    }
    refresh()
    window.addEventListener(PROJECTS_CHANGE_EVENT_BLOCK, refresh)
    return () => {
      cancelled = true
      window.removeEventListener(PROJECTS_CHANGE_EVENT_BLOCK, refresh)
    }
  }, [aiProjectId])

  const headerBlock = (
    <div className="mb-4">
      <h1 className="text-xl font-semibold tracking-tight md:text-2xl">
        {projectName || 'Thinking Organizer'}
      </h1>

      {/* Read-only. The mission is a project property and Settings → Projects
          is where project properties are edited; a second editor here meant two
          places to look when it was wrong, which is how it drifted. */}
      {projectRoot && missionStatement && (
        <p className="mt-1.5 text-sm text-foreground/80">{missionStatement}</p>
      )}
      </div>
  )

  return (
    <WorkspaceShellBlock
      shell={shell}
      sidebar={(
        <>
          <WorkspaceSidebarBlock
            title="Organizer"
            phoneListMode={phoneListMode}
            sections={[{
              id: 'projects',
              label: 'Projects',
              empty: 'No projects yet.',
              items: projectEntries.map(entry => ({
                id: entry.root,
                label: entry.name,
                icon: FolderTree,
                active: projectRoot === entry.root,
                onSelect: () => selectProject(entry.root),
              })),
            }]}
          />
          <Button
            size="sm"
            variant="outline"
            className={cn('mt-3 w-full', phoneListMode && 'mx-4 h-11 w-[calc(100%-2rem)] text-title')}
            onClick={() => window.dispatchEvent(new CustomEvent(ORGANIZER_OPEN_CREATE_PROJECT_EVENT))}
          >
            <Plus className="mr-1.5 h-4 w-4" />
            Create Project
          </Button>
        </>
      )}
      paneClassName={orgView === 'canvas' ? 'overflow-hidden' : 'overflow-y-auto px-6 py-5'}
    >
      {/* Four lenses onto the same undertakings. The queue used to sit here
          as a fifth option, which was a category error — it is a chore, not
          a lens — so it lives in the chrome beside the sidebar toggle. */}
      <div className="absolute right-3 top-3 z-40">
        <WorkspaceSegmentedBlock
          value={orgView}
          onChange={setOrgView}
          ariaLabel="Organizer view"
          options={[
            { value: 'index', label: 'Index', icon: BookText, title: 'Thinking Organizer index' },
            { value: 'lineage', label: 'Lineage', icon: Network, title: 'grew_out_of lineage' },
            { value: 'list', label: 'List', icon: List, title: 'Backlog list view' },
            { value: 'canvas', label: 'Canvas', icon: LayoutDashboard, title: 'Canvas view' },
          ]}
        />
      </div>
      {orgView !== 'canvas' && headerBlock}
      {/* The index/lineage stay mounted; the detail opens as a drawer over
          them so a peek never costs your place in the scan. */}
      {orgView === 'index' ? (
        <UndertakingIndexBlock
          projectId={aiProjectId}
          onOpenUndertaking={openUndertakingDrawer}
          onOpenTask={openTaskDrawer}
        />
      ) : orgView === 'lineage' ? (
        <UndertakingDagBlock projectId={aiProjectId} onOpenUndertaking={openUndertakingDrawer} />
      ) : (
        <BacklogOrch
          view={orgView === 'canvas' ? 'canvas' : 'list'}
          canvasProjectName={projectName}
          canvasMissionStatement={missionStatement}
        />
      )}
      {(orgView === 'index' || orgView === 'lineage') && openUndertaking && aiProjectId && (
        <UndertakingDetailDrawerBlock
          projectId={aiProjectId}
          undertakingKey={openUndertaking}
          onOpen={openUndertakingDrawer}
          onClose={() => setOpenUndertaking(null)}
        />
      )}
      {orgView === 'index' && openTask && aiProjectId && (
        <TaskDetailDrawerBlock
          projectId={aiProjectId}
          taskKey={openTask}
          onOpenUndertaking={openUndertakingDrawer}
          onClose={() => setOpenTask(null)}
        />
      )}
    </WorkspaceShellBlock>
  )
}
