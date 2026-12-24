import type { ReactNode } from 'react'
import { useMarkdownViewer } from '@/components/lego_blocks/hooks/useMarkdownViewer'
import { isExcalidrawPathBlock } from '@/services/lego_blocks/units/excalidrawPathBlock'
import { isHtmlDocumentPathBlock } from '@/services/lego_blocks/units/htmlDocumentPathBlock'

interface ClickablePathProps {
  path: string
  children: ReactNode
  className?: string
}

export default function ClickablePath({ path, children, className }: ClickablePathProps) {
  const { openFile } = useMarkdownViewer()

  const lower = path.toLowerCase()
  const isClickable = lower.endsWith('.md') || isExcalidrawPathBlock(lower) || isHtmlDocumentPathBlock(lower)

  if (!isClickable) {
    return <span className={className}>{children}</span>
  }

  return (
    <button
      onClick={e => {
        e.stopPropagation()
        openFile(path)
      }}
      className={`text-left hover:text-primary hover:underline ${className ?? ''}`}
      title={path}
    >
      {children}
    </button>
  )
}
