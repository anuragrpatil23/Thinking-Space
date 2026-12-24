import { useEffect, useState } from 'react'
import {
  AI_ACTIVITY_CALENDAR_MODE_EVENT,
  AI_ACTIVITY_POOL_HOURS_EVENT,
  AI_ACTIVITY_REST_DAYS_EVENT,
  AI_ACTIVITY_SET_MODE_EVENT,
  AI_ACTIVITY_WORK_MIX_MODE_EVENT,
  getAiActivityCalendarMode,
  getAiActivityRestDays,
  getAiActivitySetMode,
  getAiActivityThinkingPoolHours,
  getAiActivityWorkMixMode,
} from '@/services/lego_blocks/units/storageKeyBlock'

const readSettings = () => ({
  /** Days in threes from the 1st of the month, with today's three outlined. */
  setMode: getAiActivitySetMode(),
  /** Large days with their number. */
  calendarMode: getAiActivityCalendarMode(),
  /** Weekdays (0 is Sunday) marked as rest. */
  restDays: getAiActivityRestDays(),
  /** Days as rings by kind of work. */
  workMixMode: getAiActivityWorkMixMode(),
  /** Hours of thinking that fill a day. */
  poolHours: getAiActivityThinkingPoolHours(),
})

const CHANGES = [
  AI_ACTIVITY_SET_MODE_EVENT,
  AI_ACTIVITY_CALENDAR_MODE_EVENT,
  AI_ACTIVITY_REST_DAYS_EVENT,
  AI_ACTIVITY_WORK_MIX_MODE_EVENT,
  AI_ACTIVITY_POOL_HOURS_EVENT,
  'storage',
]

/** How the person likes the heatmap drawn, followed as Settings, the grid's own menu or another window changes it. */
export function useAiActivityHeatmapSettingsBlock() {
  const [settings, setSettings] = useState(readSettings)
  useEffect(() => {
    const read = () => setSettings((prev) => {
      const next = readSettings()
      return JSON.stringify(next) === JSON.stringify(prev) ? prev : next
    })
    for (const change of CHANGES) window.addEventListener(change, read)
    return () => { for (const change of CHANGES) window.removeEventListener(change, read) }
  }, [])
  return settings
}
