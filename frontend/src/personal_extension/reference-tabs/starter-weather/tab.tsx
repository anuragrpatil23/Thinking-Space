import { CloudSun } from 'lucide-react'
import { definePersonalTabBlock } from '@/components/kit/UIKit'

// STARTER: copy this folder to start a tab that fetches something from the web by itself
// (weather, prices, a feed, an account). See docs/personal-tabs/STARTERS.md.
export default definePersonalTabBlock({
  id: 'starter-weather',
  label: 'Weather',
  icon: CloudSun,
  description: 'Starter: data the tab fetches by itself. A week ahead for each of your cities.',
  load: () => import('./WeatherTabOrch'),
  // With this the desktop app keeps the forecast fresh while the tab is closed.
  sync: () => import('./weatherSyncOrch'),
  order: 903,
})
