import { Suspense, lazy } from 'react'
import { cn } from '@/lib/utils'

const SqlQueryFieldSurfaceBlock = lazy(() => import('./SqlQueryFieldSurfaceBlock'))

export interface SqlQueryFieldBlockProps {
  value: string
  onChange: (next: string) => void
  /** Ctrl/⌘+Enter, with the text as it is. */
  onRun?: (sql: string) => void
  /** For completion: each table (and saved query) and its columns. */
  tables?: Array<{ name: string; columns: string[] }>
  /** What the last run got wrong: shown under the box, its line marked. */
  problem?: { message: string; line?: number | null; column?: number | null } | null
  placeholder?: string
  /** Lines of height before it grows (4). */
  minLines?: number
  ariaLabel?: string
  className?: string
}

/**
 * The box to type SQL in, for useTabSqlBlock: SQL colours, completion of the
 * tables and columns given, Ctrl/⌘+Enter to run, and the problem from the last
 * run under it with its line marked. One CodeMirror, loaded when it is shown.
 */
export function SqlQueryFieldBlock({ className, problem, ...props }: SqlQueryFieldBlockProps) {
  const lines = props.minLines ?? 4
  return (
    <div className={cn('min-w-0', className)}>
      <div className="overflow-hidden rounded-control border border-input bg-background focus-within:ring-2 focus-within:ring-ring">
        <Suspense fallback={<div aria-hidden style={{ minHeight: `calc(${lines * 1.55}em + 20px)` }} />}>
          <SqlQueryFieldSurfaceBlock {...props} problem={problem} />
        </Suspense>
      </div>
      {problem && (
        <p role="alert" className="mt-1.5 text-label text-destructive">
          {problem.line ? `Line ${problem.line}${problem.column ? `, column ${problem.column}` : ''}: ` : ''}{problem.message}
        </p>
      )}
    </div>
  )
}

export default SqlQueryFieldBlock
