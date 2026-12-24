// New Note's title: where the note goes, and the way to change it. The project at
// its head opens the list of projects, the rest opens the note's settings: two
// buttons beside each other that read as one path.

import { useRef, useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'

import { NoteBarTipBlock } from '@/components/lego_blocks/units/NoteBarTipBlock'
import ProjectDestinationListBlock from '@/components/lego_blocks/units/ProjectDestinationListBlock'
import { PopoverBlock } from '@/components/lego_blocks/units/ui/PopoverBlock'
import { cn } from '@/lib/utils'
import type { ProjectDestinationBlock } from '@/services/lego_blocks/units/noteDestinationsBlock'
import { configuredVaultNameBlock } from '@/services/lego_blocks/units/vaultNameBlock'

/** The path as its three parts on the bar: the project (or the vault), the folder in it, the file. */
function pathParts(targetPath: string | null, fallbackName: string, project: ProjectDestinationBlock | null) {
  const leafAt = (targetPath?.lastIndexOf('/') ?? -1) + 1
  const folder = targetPath?.slice(0, leafAt) ?? ''
  const prefix = project ? `${project.segments.join('/')}/` : ''
  return {
    project: project ? project.name : configuredVaultNameBlock() ?? 'Your folder',
    folder: prefix && folder.startsWith(prefix) ? folder.slice(prefix.length) : folder,
    name: targetPath?.slice(leafAt) ?? fallbackName,
  }
}

export default function NotePathBlock({
  targetPath, fallbackName, projects, activeProjectKey, onSelectProject, phone, settingsOpen, onSettingsOpenChange, settings,
}: {
  /** The whole path, for that is what people get wrong; null while a part of it is missing. */
  targetPath: string | null
  fallbackName: string
  projects: ProjectDestinationBlock[]
  activeProjectKey: string | null
  onSelectProject: (projectKey: string | null) => void
  phone: boolean
  /** The page's, because on a phone the settings are a sheet of their own. */
  settingsOpen: boolean
  onSettingsOpenChange: (open: boolean) => void
  settings: ReactNode
}) {
  const [projectMenuOpen, setProjectMenuOpen] = useState(false)
  const pathRef = useRef<HTMLDivElement | null>(null)
  const { project, folder, name } = pathParts(targetPath, fallbackName, projects.find(({ key }) => key === activeProjectKey) ?? null)

  return (
    <div ref={pathRef} data-one-line className="flex min-w-0 items-center justify-center">
      {/* The project segment is its own control (desktop only — the phone bar
          has no room, and its sheet lists projects already). Clicking the part
          of the path that names the project opens the project list right
          there; the rest of the pill still opens the settings panel. Two
          sibling buttons, never nested — the path *is* the picker. */}
      {!phone && (
        <NoteBarTipBlock label="Change project">
          <button
            type="button"
            onClick={() => {
              onSettingsOpenChange(false)
              setProjectMenuOpen(open => !open)
            }}
            aria-expanded={projectMenuOpen}
            aria-label="Change project"
            // No right padding, and the separator lives inside this button:
            // the two halves are one path, so they have to *read* as one
            // string. Padding between them opened a gap that made `sfdl/` look
            // like a label sitting beside the path rather than the head of it.
            className={cn(
              'ltm-touch-reach ltm-motion-fast inline-flex shrink-0 items-center rounded-md py-1 pl-2 pr-0 text-reading leading-5 transition-colors hover:bg-muted hover:text-foreground',
              projectMenuOpen ? 'bg-muted text-foreground' : 'text-muted-foreground',
            )}
          >
            {/* The vault's own name when no project is chosen — it is still a
                place, and the path still starts somewhere. "No project" named
                an absence and read as a folder literally called that. */}
            {/* Never truncated. A half-eaten name ("Long-Term-Memory-iC…")
                identifies nothing, and this is the segment you are checking.
                The folder to its right gives way instead — the same
                give-way order the pill already uses, where the filename is
                the last thing to go. */}
            <span className="whitespace-nowrap">
              {project}
            </span>
            <span className="opacity-40">/</span>
          </button>
        </NoteBarTipBlock>
      )}

      {/* Names the action, not the path. The path is already on screen twice —
          in the button itself and on the "Saving to" line — so repeating it on
          hover said nothing; what the button *does* was the missing part. */}
      <NoteBarTipBlock label="Pick a destination">
      <button
        type="button"
        onClick={() => {
          setProjectMenuOpen(false)
          onSettingsOpenChange(!settingsOpen)
        }}
        aria-expanded={settingsOpen}
        aria-label="Note settings"
        className={cn(
          'ltm-touch-reach ltm-motion-fast inline-flex min-w-0 max-w-[min(34rem,62vw)] items-center gap-1.5 rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground',
          // Phone: this is the page's title, so it gets title weight and a
          // tappable row height rather than the desktop bar's quiet 14px
          // label. `max-w` above still keeps it off the control cluster.
          phone
            ? 'h-10 rounded-lg px-2.5 text-title font-medium text-foreground'
            // Butts straight against the project button to its left, which
            // owns the leading padding and the separator slash.
            : 'py-1 pl-0 pr-2.5 text-reading leading-5',
          settingsOpen && 'bg-muted text-foreground',
        )}
      >
        <span className="flex min-w-0 items-baseline">
          {/* The folder only comes along on desktop. Sharing ~170pt with the
              filename, it truncated to `lifeblood_systems/…` — enough to
              identify nothing — and pushed the filename itself down to
              `2026…` (2026-08-01). One legible name beats two illegible
              ones, and the full path is a tap away on the "Saving to" line. */}
          {folder && !phone && (
            <span className="truncate opacity-50">{folder}</span>
          )}
          {/* The folder gives way, the filename never does. */}
          <span className="shrink-0">{phone ? name.replace(/\.md$/i, '') : name}</span>
        </span>
        <ChevronDown
          className={cn(
            'shrink-0 opacity-50 transition-transform',
            phone ? 'h-4 w-4' : 'h-3.5 w-3.5',
            settingsOpen && 'rotate-180',
          )}
        />
      </button>
      </NoteBarTipBlock>

      {projectMenuOpen && !phone && (
        // Anchored to the bar, not to the trigger: the trigger is inside a
        // grid track that shrinks with the path, and a popover pinned to it
        // slid around as the folder name changed length.
        <PopoverBlock anchor={pathRef} onClose={() => setProjectMenuOpen(false)} label="Change project" align="center" gap={6} width="22rem" layer={50} className="rounded-xl p-2">
          <ProjectDestinationListBlock
            destinations={projects}
            activeKey={activeProjectKey}
            onSelect={(projectKey) => {
              onSelectProject(projectKey)
              setProjectMenuOpen(false)
            }}
            listClassName="max-h-[16rem]"
          />
        </PopoverBlock>
      )}

      {settingsOpen && !phone && (
        <PopoverBlock
          anchor={pathRef}
          onClose={() => onSettingsOpenChange(false)}
          label="Note settings"
          align="center"
          gap={8}
          // One width for both views, so pushing to the folder picker slides
          // rather than resizes. It scales with the window, inside a floor and
          // a ceiling; PopoverBlock keeps it inside a narrow one.
          width="clamp(24rem, 40vw, 46rem)"
          layer={50}
          scroll={false}
          className="rounded-xl"
        >
          {settings}
        </PopoverBlock>
      )}
    </div>
  )
}
