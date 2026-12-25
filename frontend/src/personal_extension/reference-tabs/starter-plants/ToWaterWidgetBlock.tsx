import { WidgetGlanceBlock, toTabDayBlock, type TabWidgetPropsBlock } from '@/kit/UIKit'
import { useTabLoadBlock, useTabThingsBlock } from '@/kit/DataKit'
import { LAST_WATERED, nextWaterDay, plants } from './plantsBlock'

// The tab's widget for Home (`widgets` in tab.tsx): the Today view's one question, at a glance.
// It reads the same files as the tab, and follows them the same way.

export default function ToWaterWidgetBlock({ openTab }: TabWidgetPropsBlock) {
  const garden = useTabThingsBlock(plants)
  const days = useTabLoadBlock(LAST_WATERED).value?.days
  const thirsty = days && garden.status === 'ready'
    ? garden.things.filter(plant => plant.id in days && nextWaterDay(plant, days[plant.id] ?? null) <= toTabDayBlock()).map(plant => plant.title)
    : null
  return (
    <WidgetGlanceBlock
      title="To water today"
      figure={thirsty ? thirsty.length : null}
      says={thirsty?.length === 0 ? 'Everything is watered' : thirsty?.length === 1 ? 'plant needs water' : 'plants need water'}
      lines={thirsty ?? []}
      onOpen={() => openTab({ kind: 'today' })}
    />
  )
}
