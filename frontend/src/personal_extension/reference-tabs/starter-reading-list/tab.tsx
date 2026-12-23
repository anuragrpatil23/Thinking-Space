import { BookOpen } from 'lucide-react'
import { definePersonalTabBlock } from '@/components/kit/UIKit'

// STARTER: copy this folder to start a tab that tracks a set of things
// (books, recipes, applications, plants). See docs/personal-tabs/STARTERS.md.
export default definePersonalTabBlock({
  id: 'starter-reading-list',
  label: 'Reading list',
  icon: BookOpen,
  description: 'Starter: a set of things, each its own note. Table, board, and a panel to edit one.',
  load: () => import('./ReadingListTabOrch'),
  find: () => import('./findBooksOrch'),
  order: 900,
})
