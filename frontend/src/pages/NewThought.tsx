import { memo } from 'react'
import NewNoteOrch from '@/components/orchestrators/NewNoteOrch'

// memo: persistent surface — skip re-renders caused by unrelated App shell state.
export default memo(function NewThought() {
  return (
    <div className="ltm-page h-full">
      <NewNoteOrch />
    </div>
  )
})
