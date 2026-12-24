import { useEffect, useState } from 'react'
import { WidgetGlanceBlock, toTabDayBlock, useRouteActivityListenerBlock, type TabWidgetPropsBlock } from '@/kit/UIKit'
import { useTabThingsBlock } from '@/kit/DataKit'
import { lastWateredDays, nextWaterDay, plants } from './plantsBlock'

// The tab's widget for Home (`widgets` in tab.tsx): the Today view's one question, at a glance.
// It reads the same files as the tab, and again when Home is shown.

export default function ToWaterWidgetBlock({ openTab }: TabWidgetPropsBlock) {
  const garden = useTabThingsBlock(plants)
  const [thirsty, setThirsty] = useState<string[] | null>(null)
  const [visits, setVisits] = useState(0)
  useRouteActivityListenerBlock((isShown) => { if (isShown) setVisits(count => count + 1) })
  useEffect(() => {
    if (garden.status !== 'ready') return
    let live = true
    void lastWateredDays(garden.things).then((days) => {
      if (live) setThirsty(garden.things.filter(plant => nextWaterDay(plant, days[plant.id]) <= toTabDayBlock()).map(plant => plant.title))
    })
    return () => { live = false }
  }, [garden.status, garden.things, visits])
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
