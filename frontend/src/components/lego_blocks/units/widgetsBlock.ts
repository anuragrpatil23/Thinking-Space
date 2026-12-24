import { lazy, type ComponentType } from 'react'

/** What every widget is given. */
export interface WidgetPropsBlock {
  /** Its card's size, in the canvas's own pixels. Prefer a container query for the look; this is for what must be counted. */
  width: number
  height: number
  /** Goes to an address in the app. */
  open: (address: string) => void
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
}

export const APP_WIDGETS_BLOCK: readonly WidgetBlock[] = [
  {
    id: 'latest-notes',
    name: 'Latest notes',
    says: 'What you wrote last',
    size: { w: 370, h: 262 },
    minSize: { w: 220, h: 130 },
    Component: lazy(() => import('@/components/lego_blocks/integrations/LatestNotesWidgetBlock')),
  },
]

/** The widget with this id, or undefined where this app does not have it. */
export const widgetBlock = (id: string): WidgetBlock | undefined => APP_WIDGETS_BLOCK.find(widget => widget.id === id)
