import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { EmptyStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import type { NodeRecord } from '@/services/lego_blocks/integrations/dbBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { Card, CardContent, CardHeader } from '@/components/lego_blocks/units/ui/card'

interface ExecutionProgressBlockProps {
  currentOperation: string | null
  tasks: NodeRecord[]
  tasksLoading: boolean
  tasksError: string | null
  onRefresh?: () => void
  onSelectTask: (node: NodeRecord) => void
  /** When true, skip the outer Card chrome (used inside canvas anchor wrappers
   *  that already provide their own card surface). */
  bare?: boolean
}

function formatTimestamp(value: string | undefined): string {
  if (!value) return 'unknown'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'unknown'
  return date.toLocaleString()
}

function taskRowLabel(node: NodeRecord): string {
  const ticket = node.ticket?.trim() ?? ''
  const title = node.title?.trim() ?? ''
  if (!ticket) return title || node.key
  if (!title) return ticket
  if (title.startsWith(ticket)) return title
  return `${ticket} - ${title}`
}

export default function ExecutionProgressBlock({
  currentOperation,
  tasks,
  tasksLoading,
  tasksError,
  onRefresh,
  onSelectTask,
  bare = false,
}: ExecutionProgressBlockProps) {
  const headerBlock = (
    <div className="flex items-center justify-between gap-2">
      <span className="text-sm font-semibold leading-none tracking-tight">Execution Progress</span>
      {onRefresh && (
        <Button size="sm" variant="outline" onClick={onRefresh} disabled={tasksLoading}>
          {tasksLoading ? <APP_ICONS.loading className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <APP_ICONS.refresh className="mr-1.5 h-3.5 w-3.5" />}
          Refresh
        </Button>
      )}
    </div>
  )

  const bodyBlock = (
    <div className="space-y-3">
        {currentOperation && (
          <div className="rounded-md border border-border/70 bg-muted/30 px-3 py-2 text-sm text-foreground">
            {currentOperation}
          </div>
        )}

        <div className="space-y-2">
          <div className="text-micro font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            In-Progress Tasks ({tasks.length})
          </div>
          {tasksError && (
            <div className="rounded-md border border-destructive-vivid/30 bg-destructive-vivid/10 px-3 py-2 text-sm text-destructive-strong">
              {tasksError}
            </div>
          )}
          {tasks.length === 0 && !tasksLoading && !tasksError && (
            <EmptyStateBlock compact title="No tasks in progress for this project" />
          )}
          {tasks.map((task) => (
            <button
              key={task.uuid}
              type="button"
              className="w-full rounded-md border border-border/70 px-3 py-2 text-left transition-colors hover:bg-muted/30"
              onClick={() => onSelectTask(task)}
            >
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className="text-sm font-medium text-foreground">{taskRowLabel(task)}</span>
                <span className="text-xs text-muted-foreground">
                  Owner: {task.owner || 'unassigned'} • Updated: {formatTimestamp(task.updatedAt)}
                </span>
              </div>
            </button>
          ))}
        </div>
    </div>
  )

  if (bare) {
    return (
      <div className="space-y-3">
        {headerBlock}
        {bodyBlock}
      </div>
    )
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        {headerBlock}
      </CardHeader>
      <CardContent>
        {bodyBlock}
      </CardContent>
    </Card>
  )
}
