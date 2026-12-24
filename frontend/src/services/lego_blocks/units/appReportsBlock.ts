import { useSyncExternalStore } from 'react'

// What the shell knows and Settings says, where the bars have no menu for it (iPhone and iPad): the
// debug console's unread warnings and errors, and the files the last sync could not read.

export interface AppReportsBlock {
  consoleNew: number
  unreadFiles: Array<{ path: string; error: string }>
}

let reports: AppReportsBlock = { consoleNew: 0, unreadFiles: [] }
const listeners = new Set<() => void>()

export function setAppReportBlock(part: Partial<AppReportsBlock>): void {
  reports = { ...reports, ...part }
  listeners.forEach(listener => listener())
}

const listen = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }

export function useAppReportsBlock(): AppReportsBlock {
  return useSyncExternalStore(listen, () => reports)
}
