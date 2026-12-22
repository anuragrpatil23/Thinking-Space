import { GraduationCap } from 'lucide-react'
import { definePersonalTabBlock } from '@/components/kit'

// EXAMPLE: for anyone with an exam coming. See docs/personal-tabs/EXAMPLES.md.
export default definePersonalTabBlock({
  id: 'example-past-papers',
  label: 'Past papers',
  icon: GraduationCap,
  description: 'Ten years of papers cut into questions, and what to do tonight for the most marks.',
  load: () => import('./PastPapersTabOrch'),
  order: 902,
  example: {
    who: 'For a student with exams coming. It cuts old papers into questions, keeps every try, and says what to do tonight for the most marks.',
    folder: 'Example-tabs/Past papers',
    files: () => import('./exampleFilesBlock'),
  },
  dataFolders: [{ path: 'Example-tabs/Past papers', indexed: false }],
})
