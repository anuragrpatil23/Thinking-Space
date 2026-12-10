import { useNavigate } from 'react-router-dom'
import { ChevronLeft } from 'lucide-react'

interface ToolsBreadcrumbHeaderBlockProps {
  label: string
}

// Sidebar header for the full-screen surfaces (AI, Web) that sit under the
// Tools rail item without being in its list: the surface's name, and a way
// back to Tools.
export default function ToolsBreadcrumbHeaderBlock({ label }: ToolsBreadcrumbHeaderBlockProps) {
  const navigate = useNavigate()

  return (
    <div className="mb-2 mt-4 px-4">
      <div className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
        <button
          type="button"
          onClick={() => navigate('/tools')}
          aria-label="Back to Tools"
          title="Back to Tools"
          className="ltm-motion-fast -ml-1 flex h-5 w-5 items-center justify-center rounded-full outline-none transition-colors hover:bg-accent hover:text-foreground focus:outline-none focus-visible:outline-none"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </button>
        <span className="text-foreground">{label}</span>
      </div>
    </div>
  )
}
