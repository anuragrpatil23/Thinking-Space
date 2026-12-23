import { ChevronRight, User } from 'lucide-react'
import { cn } from '@/lib/utils'
import { SearchFieldBlock } from '@/components/lego_blocks/units/ui/FieldsBlock'
import { SETTINGS_PANE_WIDTH_BLOCK, SettingsSectionHeaderBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { type SettingsSearchEntryBlock } from '@/components/lego_blocks/units/settingsPagesBlock'
import { useUserProfileBlock } from '@/components/lego_blocks/hooks/shared/useUserProfileBlock'
import { useShownUserProfileBlock } from '@/components/lego_blocks/hooks/shared/useShownUserProfileBlock'
import { panelClassBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'

// The top of Settings' list: the search field and the card for you (your name, which
// opens Profile). On the phone they sit under the large title, as in iOS Settings.

export function SettingsListHeaderBlock({
  query,
  onQueryChange,
  profileActive,
  onOpenProfile,
  phone,
}: {
  query: string
  onQueryChange: (next: string) => void
  profileActive: boolean
  onOpenProfile: () => void
  phone: boolean
}) {
  const { profile } = useUserProfileBlock()
  const shown = useShownUserProfileBlock(profile)
  return (
    <div className={cn(phone ? 'space-y-4 px-4 pb-2' : 'mb-4 space-y-2.5')}>
      <SearchFieldBlock value={query} onChange={onQueryChange} placeholder={phone ? 'Search' : 'Search settings'} className="max-w-none" />
      {!query && (
        <button
          type="button"
          onClick={onOpenProfile}
          aria-current={profileActive ? 'page' : undefined}
          className={cn(
            'flex w-full items-center gap-3 text-left transition-colors',
            phone
              ? 'rounded-panel bg-card px-4 py-3 active:bg-muted'
              : 'rounded-control px-2 py-2 hover:bg-border/70',
            !phone && profileActive && 'bg-card shadow-sm ring-1 ring-border',
          )}
        >
          <span className={cn(
            'flex shrink-0 items-center justify-center rounded-full bg-tone-violet-solid font-semibold text-white',
            phone ? 'h-14 w-14 text-title' : 'h-8 w-8 text-body',
          )}>
            {shown.symbol || <User className={phone ? 'h-7 w-7' : 'h-4 w-4'} aria-hidden />}
          </span>
          <span className="min-w-0 flex-1">
            <span className={cn('block truncate font-semibold text-foreground', phone ? 'text-title' : 'text-body')}>{shown.name ?? 'Add your name'}</span>
            <span className={cn('block truncate text-muted-foreground', phone ? 'text-body' : 'text-label')}>About you</span>
          </span>
          {phone && <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60" aria-hidden />}
        </button>
      )}
    </div>
  )
}

/** The pane while searching: every matching setting, with the page it is on. */
export function SettingsFindResultsBlock({
  query,
  results,
  pageLabelOf,
  onOpen,
}: {
  query: string
  results: SettingsSearchEntryBlock[]
  pageLabelOf: (page: string) => string
  onOpen: (entry: SettingsSearchEntryBlock) => void
}) {
  const count = results.length
  return (
    <>
      <SettingsSectionHeaderBlock
        title={count === 0 ? `No setting matches “${query.trim()}”` : `${count} ${count === 1 ? 'setting matches' : 'settings match'} “${query.trim()}”`}
        description={count === 0 ? 'Try another word: what it does, or where it shows.' : 'Choose one to open its page.'}
      />
      {count > 0 && (
        <div className={cn(SETTINGS_PANE_WIDTH_BLOCK, panelClassBlock(), 'divide-y divide-border/60 overflow-hidden')}>
          {results.map(entry => (
            <button
              key={`${entry.page}:${entry.label}`}
              type="button"
              onClick={() => onOpen(entry)}
              className="flex w-full items-center gap-4 px-3.5 py-3 text-left transition-colors hover:bg-muted/60"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-body font-medium leading-tight text-foreground">{entry.label}</span>
                <span className="block text-label text-muted-foreground">{pageLabelOf(entry.page)}</span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60" aria-hidden />
            </button>
          ))}
        </div>
      )}
    </>
  )
}
