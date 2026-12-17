import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { getVisibleToolsSubtabs } from '@/components/lego_blocks/units/toolsSubtabsBlock'
import { useWorkspaceShellBlock } from '@/components/lego_blocks/hooks/useWorkspaceShellBlock'
import { WorkspaceShellBlock } from '@/components/lego_blocks/integrations/WorkspaceShellBlock'
import { WorkspaceSidebarBlock } from '@/components/lego_blocks/units/ui/WorkspaceSidebarBlock'
import { toolsSidebarChromeBlock } from '@/services/lego_blocks/units/toolsSidebarChromeBlock'

export { isToolsShellRoute } from '@/components/lego_blocks/units/toolsSubtabsBlock'

/** The Tools section's frame. With no tools in it (today) there is no sidebar, only the landing page. */
export default function ToolsShellBlock() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const tools = getVisibleToolsSubtabs()
  const shell = useWorkspaceShellBlock({
    route: '/tools',
    chrome: toolsSidebarChromeBlock,
    label: 'Tools',
    collapsedStorageKey: 'tools-sidebar-collapsed',
    collapsedStorage: 'session',
    hasSidebar: tools.length > 0,
  })

  return (
    <WorkspaceShellBlock
      shell={shell}
      sidebar={tools.length > 0 && (
        <WorkspaceSidebarBlock
          title="Tools"
          phoneListMode={shell.phoneListMode}
          sections={[{
            id: 'tools',
            label: 'Tools',
            items: tools.map(tool => ({
              id: tool.id,
              label: tool.label,
              icon: tool.icon,
              active: tool.isActive(pathname),
              onSelect: () => shell.select(() => navigate(tool.to)),
            })),
          }]}
        />
      )}
      paneClassName=""
    >
      <Outlet />
    </WorkspaceShellBlock>
  )
}
