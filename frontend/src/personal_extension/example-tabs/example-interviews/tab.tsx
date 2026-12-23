import { Mic } from 'lucide-react'
import { definePersonalTabBlock } from '@/components/kit/UIKit'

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
    uses: [
      { what: "An AI on your Mac, and no other", how: "It looks for passages you may have missed, using only a model running on your own Mac. If there is none, it asks nobody, so what people told you in confidence stays with you." },
      { what: "Checking every quote", how: "An AI can make up a quotation. Each one it suggests is checked against the transcript, and dropped if the words aren't there." },
      { what: "Your transcripts, as files", how: "Interviews, themes and the passages you mark are plain files in your folder, so any editor or agent can read them." },
    ],
    folder: 'Example-tabs/Interviews',
    files: () => import('./exampleFilesBlock'),
  },
  dataFolders: [{ path: 'Example-tabs/Interviews', indexed: false }],
})
