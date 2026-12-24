/** Whether a file lies in a folder named for backups: `backups`, `_backup`, `Backup 2026-12`, `templates-backups`. What is in
 *  one is an old copy of something, so where two files claim the same thing, it gives way. */
export const isInBackupFolderBlock = (path: string): boolean =>
  path.split('/').slice(0, -1).some(folder => /(^|[^a-z])back[-_]?ups?([^a-z]|$)/i.test(folder))
