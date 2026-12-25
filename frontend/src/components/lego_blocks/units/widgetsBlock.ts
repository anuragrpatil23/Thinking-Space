import { createElement, lazy, type ComponentType } from 'react'
import { personalTabPlaceRouteBlock, personalTabRouteBlock, type PersonalTabManifestBlock, type TabWidgetBlock } from '@/components/lego_blocks/units/personalTabManifestBlock'
import { PERSONAL_TABS_BLOCK } from '@/components/lego_blocks/units/personalTabsBlock'

/** What every widget is given. */
export interface WidgetPropsBlock {
  /** Its card's size, in the canvas's own pixels. Prefer a container query for the look; this is for what must be counted. */
  width: number
  height: number
  /** Goes to an address in the app. */
  open: (address: string) => void
  /** Today's note is on the page already (the iPhone's Home): a widget that lists notes passes over it. */
  withoutToday?: boolean
}

export interface WidgetSizeBlock { w: number; h: number }

/** A small live card for Home. The person puts it where they like; moving, sizing, locking and saving are the canvas's. */
export interface WidgetBlock {
  /** Written into the canvas file: never changed once people have it. */
  id: string
  name: string
  /** One line under its picture where it is added. */
  says: string
  size: WidgetSizeBlock
  minSize: WidgetSizeBlock
  Component: ComponentType<WidgetPropsBlock>
  /** The personal tab it comes from. */
  tab?: { id: string; label: string }
}

export const APP_WIDGETS_BLOCK: readonly WidgetBlock[] = [
  {
    id: 'latest-notes',
    name: 'Latest notes',
    says: 'What you wrote last',
    size: { w: 370, h: 262 },
    minSize: { w: 220, h: 130 },
    Component: lazy(() => import('@/components/lego_blocks/units/LatestNotesWidgetBlock')),
  },
]

/** A tab's widget as the canvas knows it: with the tab's id before its own, and a way into that tab only. */
export function tabWidgetBlock(tab: Pick<PersonalTabManifestBlock, 'id' | 'label'>, widget: TabWidgetBlock): WidgetBlock {
  return {
    id: `${tab.id}/${widget.id}`,
    name: widget.name,
    says: widget.says,
    size: widget.size,
    minSize: widget.minSize ?? { w: 160, h: 120 },
    tab: { id: tab.id, label: tab.label },
    Component: lazy(async () => {
      const { default: Inside } = await widget.load()
      return {
        default: ({ width, height, open }: WidgetPropsBlock) => createElement(Inside, {
          width,
          height,
          openTab: place => open(place === undefined ? personalTabRouteBlock(tab.id) : personalTabPlaceRouteBlock(tab.id, place)),
        }),
      }
    }),
  }
}

/** What the person's tabs offer. */
export const TAB_WIDGETS_BLOCK: readonly WidgetBlock[] = PERSONAL_TABS_BLOCK.flatMap(tab => (tab.widgets ?? []).map(widget => tabWidgetBlock(tab, widget)))

/** The widget with this id, or undefined where this app does not have it. */
export const widgetBlock = (id: string): WidgetBlock | undefined => [...APP_WIDGETS_BLOCK, ...TAB_WIDGETS_BLOCK].find(widget => widget.id === id)
