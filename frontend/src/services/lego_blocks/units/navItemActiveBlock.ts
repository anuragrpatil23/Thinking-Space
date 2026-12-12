/** Whether a destination is where the person is: its own route, or anything
 *  under one of the extra paths it answers for. Used by the rail, the drawer
 *  and ⌘K, so all three light up together. */
export function isNavItemActiveBlock(
  pathname: string,
  item: { to: string; activePaths?: string[] },
): boolean {
  if (pathname === item.to) return true
  const activePaths = item.activePaths ?? []
  return activePaths.some((path) => pathname === path || pathname.startsWith(`${path}/`))
}
