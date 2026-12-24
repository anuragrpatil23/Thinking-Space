import { useEffect, useState } from 'react'
import TagChipListBlock from '@/components/lego_blocks/units/TagChipListBlock'
import { StateLineBlock } from '@/components/lego_blocks/units/ui/StateBlock'

/** The tags of the file that is picked, under the file list's header. */
export default function ExplorerFileInfoBlock({ path, loadFileTags }: { path: string; loadFileTags: (path: string) => Promise<string[]> }) {
  const [tags, setTags] = useState<string[] | null>(null)
  const [isLoading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    void loadFileTags(path).catch(() => []).then(found => {
      if (cancelled) return
      setTags(found)
      setLoading(false)
    })
    return () => { cancelled = true }
  }, [path, loadFileTags])

  return (
    <div className="mt-1.5 min-h-[24px] rounded-control bg-muted/60 px-2 py-1.5">
      {isLoading
        ? <StateLineBlock kind="waiting" inline>Reading the tags</StateLineBlock>
        : <TagChipListBlock tags={tags ?? []} variant="solid" emptyMessage="No tags" keyPrefix={`explorer-info-${path}`} />}
    </div>
  )
}
