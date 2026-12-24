import { useSyncExternalStore } from 'react'

// What the shell knows and Settings says, where the bars have no menu for it (iPhone and iPad): the
// debug console's unread warnings and errors, and the files the last sync could not read. And whether the
// index was ever read through: before that, that it holds nothing says nothing.

export interface AppReportsBlock {
  consoleNew: number
  unreadFiles: Array<{ path: string; error: string }>
  /** True once a sync has ended, now or at an earlier start, also one that failed. */
  indexWasRead: boolean
}

let reports: AppReportsBlock = { consoleNew: 0, unreadFiles: [], indexWasRead: false }
const listeners = new Set<() => void>()

export function setAppReportBlock(part: Partial<AppReportsBlock>): void {
  reports = { ...reports, ...part }
  listeners.forEach(listener => listener())
}

const listen = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }

export function useAppReportsBlock(): AppReportsBlock {
  return useSyncExternalStore(listen, () => reports)
}
