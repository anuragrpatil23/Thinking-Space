import { Activity } from 'lucide-react'
import { definePersonalTabBlock } from '@/components/kit/UIKit'

// STARTER: copy this folder to start a tab that records a number over time
// (weight, spending, hours, mood). See docs/personal-tabs/STARTERS.md.
export default definePersonalTabBlock({
  id: 'starter-daily-log',
  label: 'Daily log',
  icon: Activity,
  description: 'Starter: a number a day. Headline figures, a chart, the entries, and a goal that follows you.',
  load: () => import('./DailyLogTabOrch'),
  settings: () => import('./DailyLogSettingsOrch'),
  order: 901,
})
