import { type LucideIcon } from 'lucide-react'
import { WorkspaceSidebarBlock, type WorkspaceNavSectionBlock } from '@/components/lego_blocks/units/ui/WorkspaceSidebarBlock'
import TickerLogoBlock from '@/personal_extension/components/lego_blocks/units/TickerLogoBlock'
import type {
  WebullStudyStateBlock,
  WebullUniverseCompanyBlock,
  WebullUniverseGroupBlock,
} from '@/personal_extension/services/lego_blocks/units/webullCompanyUniverseBlock'
import { cn } from '@/lib/utils'

// The F9 sidebar: the views, then every company the vault knows about in three
// groups (held, watchlist, researched). Groups start folded with their counts
// showing, and every company carries a study marker — the unstudied ones are
// meant to be noticed.

const GROUPS_BLOCK: Array<{ id: WebullUniverseGroupBlock; label: string; hint: string }> = [
  { id: 'held', label: 'Held', hint: 'Companies you hold, by share of cost' },
  { id: 'watchlist', label: 'Watchlist', hint: 'Studied, not held' },
  { id: 'researched', label: 'To research', hint: 'Research collected, no study yet' },
]
const OPEN_GROUPS_STORAGE_KEY_BLOCK = 'webull_sidebar_open_groups_v1'

const STUDY_LABEL_BLOCK: Record<WebullStudyStateBlock, string> = {
  current: 'Studied',
  due: 'Study due for review',
  none: 'Not studied yet',
}

/** ● studied · ◐ due for review · ○ not studied */
function StudyMarkerBlock({ state, onDark }: { state: WebullStudyStateBlock; onDark?: boolean }) {
  return (
    <span
      aria-label={STUDY_LABEL_BLOCK[state]}
      className={cn(
        'h-[7px] w-[7px] shrink-0 rounded-full',
        state === 'current' && (onDark ? 'bg-card' : 'bg-emerald-500'),
        state === 'due' && (onDark
          ? 'bg-[linear-gradient(90deg,#fff_50%,transparent_50%)] ring-1 ring-white dark:bg-[linear-gradient(90deg,#18181b_50%,transparent_50%)] dark:ring-zinc-900'
          : 'bg-[linear-gradient(90deg,#f59e0b_50%,transparent_50%)] ring-1 ring-amber-500'),
        state === 'none' && (onDark ? 'ring-1 ring-white/70 dark:ring-zinc-900/70' : 'ring-1 ring-zinc-400/70 dark:ring-zinc-500'),
      )}
    />
  )
}

function CompanyAvatarBlock({ company, executionRoot, className }: { company: WebullUniverseCompanyBlock; executionRoot: string | null; className: string }) {
  if (company.ticker && executionRoot) {
    return <TickerLogoBlock ticker={company.ticker} executionRoot={executionRoot} className={className} />
  }
  const initial = (company.name ?? company.ticker ?? '?').charAt(0).toUpperCase()
  return (
    <span className={cn(className, 'flex items-center justify-center rounded-full bg-border text-[9px] font-semibold text-muted-foreground')}>
      {initial}
    </span>
  )
}

/** Fired by a view that needs the width: the sidebar folds its business groups. */
export const WEBULL_FOLD_SIDEBAR_GROUPS_EVENT_BLOCK = 'ltm-webull-fold-sidebar-groups'

export interface WebullSidebarViewBlock {
  id: string
  label: string
  icon: LucideIcon
  active: boolean
  onSelect: () => void
}

interface WebullSidebarBlockProps {
  phoneListMode: boolean
  views: WebullSidebarViewBlock[]
  companies: WebullUniverseCompanyBlock[]
  activeCompanyKey: string | null
  onSelectCompany: (company: WebullUniverseCompanyBlock) => void
  executionRoot: string | null
}

export default function WebullSidebarBlock({
  phoneListMode,
  views,
  companies,
  activeCompanyKey,
  onSelectCompany,
  executionRoot,
}: WebullSidebarBlockProps) {
  const studiedCount = companies.filter(c => c.studyState !== 'none').length
  const share = (company: WebullUniverseCompanyBlock) => (company.costShare !== null
    ? `${(company.costShare * 100).toFixed(company.costShare >= 0.1 ? 0 : 1)}%`
    : null)

  // F9's sidebar is the general workspace sidebar with F9's data: the views,
  // then the businesses in their three groups.
  const sections: WorkspaceNavSectionBlock[] = [
    {
      id: 'views',
      label: 'Webull',
      // The iPhone's large title already says which tab this is.
      phoneLabel: '',
      items: views.map(view => ({ id: view.id, label: view.label, icon: view.icon, active: view.active, onSelect: view.onSelect })),
    },
    {
      id: 'businesses',
      label: 'Businesses',
      trailing: `${studiedCount}/${companies.length} studied`,
      trailingHint: `${studiedCount} of ${companies.length} studied`,
      groups: GROUPS_BLOCK.map((group) => {
        const members = companies.filter(c => c.group === group.id)
        const studied = members.filter(c => c.studyState !== 'none').length
        return {
          id: group.id,
          label: group.label,
          hint: group.hint,
          count: `${studied}/${members.length}`,
          countTitle: `${studied} of ${members.length} studied`,
          phoneCount: `${studied}/${members.length} studied`,
          items: members.map(company => ({
            id: company.key,
            label: company.ticker ?? company.name ?? '',
            title: `${company.name ?? company.ticker ?? ''} · ${STUDY_LABEL_BLOCK[company.studyState]}`,
            leading: <CompanyAvatarBlock company={company} executionRoot={executionRoot} className="h-4 w-4" />,
            phoneLeading: <CompanyAvatarBlock company={company} executionRoot={executionRoot} className="h-[22px] w-[22px]" />,
            trailing: (onDark: boolean) => (
              <>
                {share(company)}
                <StudyMarkerBlock state={company.studyState} onDark={onDark} />
              </>
            ),
            phoneTrailing: (
              <span className="flex items-center gap-2">
                {share(company)}
                <StudyMarkerBlock state={company.studyState} />
              </span>
            ),
            active: company.key === activeCompanyKey,
            onSelect: () => onSelectCompany(company),
          })),
        }
      }),
    },
  ]

  return (
    <WorkspaceSidebarBlock
      title="F9"
      ariaLabel="F9 views"
      sections={sections}
      phoneListMode={phoneListMode}
      openGroupsStorageKey={OPEN_GROUPS_STORAGE_KEY_BLOCK}
      foldGroupsEvent={WEBULL_FOLD_SIDEBAR_GROUPS_EVENT_BLOCK}
    />
  )
}
