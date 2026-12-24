import { Laptop } from 'lucide-react'
import { definePersonalTabBlock } from '@/kit/UIKit'

// STARTER: copy this folder to start a tab for choosing between things (laptops, flats, schools,
// job offers). See docs/personal-tabs/STARTERS.md.
export default definePersonalTabBlock({
  id: 'starter-laptops',
  label: 'Laptops',
  icon: Laptop,
  description: 'Starter: choosing between things. Which one is best, and why, with a slider between two wishes.',
  load: () => import('./LaptopsTabOrch'),
  order: 906,
})
