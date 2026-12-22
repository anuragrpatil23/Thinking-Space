import { Mic } from 'lucide-react'
import { definePersonalTabBlock } from '@/components/kit'

// EXAMPLE: for anyone who learns by interviewing people. See docs/personal-tabs/EXAMPLES.md.
export default definePersonalTabBlock({
  id: 'example-interviews',
  label: 'Interviews',
  icon: Mic,
  description: 'Who said what, and who stands behind each sentence you write.',
  load: () => import('./InterviewsTabOrch'),
  order: 900,
  example: {
    who: 'For anyone who learns by asking people: a student, a journalist, a researcher. See who stands behind every sentence you write.',
    folder: 'Example-tabs/Interviews',
    files: () => import('./exampleFilesBlock'),
  },
  dataFolders: [{ path: 'Example-tabs/Interviews', indexed: false }],
})
