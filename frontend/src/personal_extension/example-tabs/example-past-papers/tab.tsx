import { GraduationCap } from 'lucide-react'
import { definePersonalTabBlock } from '@/components/kit/UIKit'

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
    uses: [
      { what: "Reading PDFs", how: "In the Mac app it cuts an old exam paper into its questions, and you fix any it got wrong." },
      { what: "Writing by hand", how: "You answer beside the printed question, typing or with a pencil on an iPad. Each try is kept as a note of its own." },
      { what: "No AI and no service", how: "What to do tonight is worked out from your own marks: plain arithmetic on your files." },
    ],
    folder: 'Example-tabs/Past papers',
    files: () => import('./exampleFilesBlock'),
  },
  dataFolders: [{ path: 'Example-tabs/Past papers', indexed: false }],
})
