import { Component, lazy, Suspense, type ComponentType, type ReactNode } from 'react'
import { usePersonalTabNameBlock } from '@/components/lego_blocks/hooks/usePersonalTabNameBlock'
import type { PersonalTabManifestBlock } from '@/components/lego_blocks/units/personalTabManifestBlock'
import { ErrorStateBlock, LoadingStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { ensureTabFolderGrantsOrch } from '@/services/orchestrators/tabFolderGrantsOrch'

// Shows one personal tab. A tab is code the app did not ship, so it is kept
// behind a boundary: a tab that fails to load, or throws while drawing, shows
// its own error here and the rest of the app carries on. Its Settings page
// (PersonalTabSettingsBlock) is kept behind the same boundary.

const pages = new Map<string, ComponentType>()

function pageOf(tab: PersonalTabManifestBlock): ComponentType {
  let page = pages.get(tab.id)
  if (!page) {
    // The folders the person gave the tab are known before its code runs.
    page = lazy(() => ensureTabFolderGrantsOrch().then(tab.load))
    pages.set(tab.id, page)
  }
  return page
}

export class PersonalTabBoundary extends Component<{ label: string; children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error) {
    console.error(`[personal-tab] "${this.props.label}" failed`, error)
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="mx-auto w-full max-w-[880px] px-6 py-10">
        <ErrorStateBlock
          title={`“${this.props.label}” ran into a problem`}
          description={(
            <>
              The rest of the app is fine. Tell your agent this tab is broken and give it this message:
              <span className="mt-2 block break-words font-mono text-label text-foreground">{this.state.error.message}</span>
            </>
          )}
          onRetry={() => this.setState({ error: null })}
        />
      </div>
    )
  }
}

export default function PersonalTabHostBlock({ tab }: { tab: PersonalTabManifestBlock }) {
  const Page = pageOf(tab)
  const label = usePersonalTabNameBlock(tab.id, tab.label)
  return (
    <PersonalTabBoundary key={tab.id} label={label}>
      <Suspense fallback={<div className="mx-auto w-full max-w-[880px] px-6 py-10"><LoadingStateBlock /></div>}>
        <Page />
      </Suspense>
    </PersonalTabBoundary>
  )
}
