import { Shapes } from 'lucide-react'
import { definePersonalTabBlock } from '@/components/kit/UIKit'

// STARTER: not a tab to copy whole. It shows every kit piece the other two
// starters do not, each working, so you can see a piece before choosing it.
export default definePersonalTabBlock({
  id: 'starter-kit-gallery',
  label: 'Kit gallery',
  icon: Shapes,
  description: 'Every piece of the kit, working, with sample data. Look here before building anything by hand.',
  load: () => import('./KitGalleryTabOrch'),
  order: 904,
})
