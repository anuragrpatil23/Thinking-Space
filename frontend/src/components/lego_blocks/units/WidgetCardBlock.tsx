import { Suspense, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import RuntimeErrorBoundaryBlock from '@/components/lego_blocks/units/RuntimeErrorBoundaryBlock'
import { widgetBlock } from '@/components/lego_blocks/units/widgetsBlock'
import { logWarn } from '@/services/lego_blocks/units/debugLogBlock'

/** The inside of a widget's card. It loads once the card has been seen, and stays. A widget this app does not have, or
 *  one that fails, is a quiet line with its name: the card keeps its place, and nothing else on Home notices. */
export default function WidgetCardBlock({ widgetId, name, width, height, isSeen, isDark, open, withoutToday }: {
  widgetId: string
  name: string
  width: number
  height: number
  isSeen: boolean
  isDark: boolean
  /** Goes to an address its own way; else the app's usual one. */
  open?: (address: string) => void
  withoutToday?: boolean
}) {
  const navigate = useNavigate()
  const [wasSeen, setWasSeen] = useState(isSeen)
  if (isSeen && !wasSeen) setWasSeen(true)
  const widget = widgetBlock(widgetId)
  const quiet = (says: string) => <p className="flex h-full items-center justify-center p-4 text-center text-label text-muted-foreground">{says}</p>
  return (
    <div className={`h-full w-full text-foreground${isDark ? ' dark' : ''}`}>
      {!widget ? quiet(`${name || 'This widget'} is not in this app`) : wasSeen && (
        <RuntimeErrorBoundaryBlock onError={report => logWarn(`The widget ${widget.name} could not load.`, report.message, 'Home')} renderFallback={() => quiet(`${widget.name} could not load`)}>
          <Suspense fallback={null}>
            <widget.Component width={width} height={height} open={open ?? navigate} withoutToday={withoutToday} />
          </Suspense>
        </RuntimeErrorBoundaryBlock>
      )}
    </div>
  )
}
