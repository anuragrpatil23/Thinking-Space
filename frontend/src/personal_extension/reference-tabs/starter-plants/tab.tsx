import { Sprout } from 'lucide-react'
import { definePersonalTabBlock } from '@/kit/UIKit'

// STARTER: copy this folder to start a tab about things that each gather their
// own history (plants, cars, clients, projects). See docs/personal-tabs/STARTERS.md.
export default definePersonalTabBlock({
  id: 'starter-plants',
  label: 'Plants',
  icon: Sprout,
  description: 'Starter: things that each own a folder. A watering log and a care journal per plant.',
  load: () => import('./PlantsTabOrch'),
  widgets: [{ id: 'to-water', name: 'To water today', says: 'which plants are thirsty', size: { w: 240, h: 170 }, load: () => import('./ToWaterWidgetBlock') }],
  order: 902,
})
