import type { ReactNode } from 'react'

/** One titled part of a status window: its name, maybe one button, then its facts (`WorkspaceFactRowBlock` with `dense`). */
export default function StatusPartBlock({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="text-body leading-5">
      <div className="mb-1 flex min-h-7 items-center justify-between gap-3">
        <h3 className="font-semibold text-foreground">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  )
}
