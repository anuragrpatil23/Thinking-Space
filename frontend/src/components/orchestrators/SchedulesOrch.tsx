import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { CalendarClock, Plus } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { useScheduleListBlock } from '@/components/lego_blocks/hooks/useScheduleListBlock'
import { useWorkspaceShellBlock } from '@/components/lego_blocks/hooks/useWorkspaceShellBlock'
import ScheduleFormBlock from '@/components/lego_blocks/integrations/ScheduleFormBlock'
import ScheduleRunControlsBlock from '@/components/lego_blocks/integrations/ScheduleRunControlsBlock'
import NotificationsConfigBlock from '@/components/lego_blocks/integrations/NotificationsConfigBlock'
import { WorkspaceShellBlock } from '@/components/lego_blocks/integrations/WorkspaceShellBlock'
import { ListGroupBlock, ListRowBlock } from '@/components/lego_blocks/units/ui/ListBlock'
import { BannerBlock, EmptyStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { WorkspaceSectionLabelBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { WorkspaceSidebarBlock } from '@/components/lego_blocks/units/ui/WorkspaceSidebarBlock'
import { cn } from '@/lib/utils'
import { isSchedulesBridgeAvailable, type ScheduleSpecBlock, type ScheduleTriggerSpecBlock } from '@/services/lego_blocks/integrations/schedulesBlock'
import { toolsSidebarChromeBlock } from '@/services/lego_blocks/units/toolsSidebarChromeBlock'
import { SpinnerBlock } from '@/components/lego_blocks/units/ui/SpinnerBlock'
import { HeadingBlock } from '@/components/lego_blocks/units/ui/HeadingBlock'

interface SchedulesOrchProps {
  active?: boolean
}

function parseRoute(pathname: string): { mode: 'list' | 'create' | 'edit'; editKey?: string } {
  if (pathname === '/ai/schedules/new') return { mode: 'create' }
  const editMatch = /^\/ai\/schedules\/([a-z0-9][a-z0-9-]{0,62})$/.exec(pathname)
  if (editMatch) return { mode: 'edit', editKey: editMatch[1] }
  return { mode: 'list' }
}

function pad2(n: number): string { return String(n).padStart(2, '0') }
function summarizeSchedule(trigger: ScheduleTriggerSpecBlock): string {
  if (trigger.kind === 'interval') {
    const s = trigger.seconds
    if (s >= 3600 && s % 3600 === 0) return `Every ${s / 3600}h`
    if (s >= 60 && s % 60 === 0) return `Every ${s / 60}m`
    return `Every ${s}s`
  }
  if (trigger.kind === 'window') {
    const { start, stop } = trigger
    return `${pad2(start.hour)}:${pad2(start.minute)} – ${pad2(stop.hour)}:${pad2(stop.minute)}`
  }
  const times = trigger.entries.map((e) => `${pad2(e.hour)}:${pad2(e.minute)}`)
  // De-dup so calendars expanded across weekdays don't show "09:00 · 09:00 · ..."
  return Array.from(new Set(times)).join(' · ')
}

/** Schedules live in the Mac app's main process; a phone, an iPad and the web app say so. */
export default function SchedulesOrch(props: SchedulesOrchProps) {
  if (!isSchedulesBridgeAvailable()) {
    return <EmptyStateBlock fill icon={CalendarClock} title="Schedules run on your Mac" description="Open Thinking Space there to see, add or change them." />
  }
  return <DesktopSchedulesOrch {...props} />
}

function DesktopSchedulesOrch({ active = true }: SchedulesOrchProps) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { mode, editKey } = parseRoute(pathname)
  const [activeSpec, setActiveSpec] = useState<ScheduleSpecBlock | null>(null)
  const { schedules, externalAgents, loading, error, refresh } = useScheduleListBlock()
  const shell = useWorkspaceShellBlock({
    route: '/ai/schedules',
    // Schedules lights the Tools rail item, and uses its top-bar button too.
    chrome: toolsSidebarChromeBlock,
    label: 'Schedules',
    collapsedStorageKey: 'schedules-sidebar-collapsed',
    active,
  })
  const open = (to: string) => shell.select(() => navigate(to))

  return (
    <WorkspaceShellBlock
      shell={shell}
      sidebar={(
        <WorkspaceSidebarBlock
          title="Schedules"
          phoneListMode={shell.phoneListMode}
          sections={[
            {
              id: 'new',
              label: 'Schedules',
              items: [{ id: 'new', label: 'New schedule', icon: Plus, active: mode === 'create', onSelect: () => open('/ai/schedules/new') }],
            },
            {
              id: 'schedules',
              empty: loading || error ? undefined : 'No schedules yet.',
              items: schedules.map(({ spec, status }) => {
                const standing = !spec.enabled ? 'Off' : status.loaded ? 'On' : 'On, but not loaded'
                return {
                  id: spec.key,
                  label: spec.title,
                  detail: summarizeSchedule(spec.schedule),
                  title: `${spec.description ?? spec.title} · ${standing}`,
                  leading: (
                    <span className="flex h-4 w-4 shrink-0 items-center justify-center">
                      <span className={cn('h-2 w-2 rounded-full', !spec.enabled ? 'bg-muted-foreground/40' : status.loaded ? 'bg-success-solid' : 'bg-warning-solid')} />
                    </span>
                  ),
                  trailing: !spec.enabled ? 'Off' : status.loaded ? undefined : '!',
                  active: editKey === spec.key,
                  onSelect: () => open(`/ai/schedules/${spec.key}`),
                }
              }),
            },
          ]}
        />
      )}
      sidebarFooter={(
        <button
          type="button"
          onClick={() => void refresh()}
          disabled={loading}
          className="ltm-motion-fast flex w-full items-center gap-2 border-t border-border/60 px-5 py-2.5 text-label text-muted-foreground transition-colors hover:text-foreground"
        >
          <SpinnerBlock icon={APP_ICONS.refresh} turning={loading} />
          Refresh
        </button>
      )}
      paneClassName=""
    >
        <div className="mx-auto w-full max-w-3xl px-6 py-6">
          <header className="mb-4">
            <HeadingBlock level="page" className="mb-1">Schedules</HeadingBlock>
            <p className="text-body text-muted-foreground">
              Background tasks that run on a schedule — anchor pings, auto-commits, scheduled agent runs.
            </p>
          </header>

          <div className="mb-6 space-y-3">
            <BannerBlock tone="warn" title="Heads up">
              Scheduled jobs run through Thinking Space itself, so the app needs to be running at the scheduled time. Quitting the app pauses your schedules.
            </BannerBlock>
            {error && <BannerBlock tone="bad" title="The schedules could not be loaded">{error}</BannerBlock>}
          </div>

          {(mode === 'create' || mode === 'edit') && (
            <HeadingBlock level="section">{mode === 'create' ? 'New schedule' : (activeSpec?.title ?? 'Edit schedule')}</HeadingBlock>
          )}

          {mode === 'list' && (
            <div className="space-y-4">
              <EmptyStateBlock
                compact
                title="No schedule open"
                description="Pick a schedule from the left to edit it, or create a new one."
                action={{ label: 'New schedule', icon: Plus, onClick: () => open('/ai/schedules/new') }}
              />
              <NotificationsConfigBlock />
              {externalAgents.length > 0 && (
                <div>
                  <WorkspaceSectionLabelBlock>{`Other programs' agents · ${externalAgents.length}`}</WorkspaceSectionLabelBlock>
                  <ListGroupBlock>
                    {externalAgents.map(agent => <ListRowBlock key={agent.label} title={agent.label} />)}
                  </ListGroupBlock>
                </div>
              )}
            </div>
          )}

          {mode === 'edit' && activeSpec && (
            <div className="mb-6">
              <ScheduleRunControlsBlock
                spec={activeSpec}
                onChanged={() => void refresh()}
              />
            </div>
          )}

          {(mode === 'create' || mode === 'edit') && (
            <ScheduleFormBlock
              key={mode === 'edit' ? `edit-${editKey}` : 'create'}
              mode={mode}
              editKey={editKey}
              onLoaded={setActiveSpec}
              onSaved={(spec) => {
                setActiveSpec(spec)
                void refresh()
              }}
            />
          )}
        </div>
    </WorkspaceShellBlock>
  )
}
