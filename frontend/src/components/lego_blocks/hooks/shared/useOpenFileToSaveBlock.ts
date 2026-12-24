import { useEffect, useRef } from 'react'

import { holdOpenFileBlock } from '@/services/lego_blocks/units/openFilesBlock'

/** This page has `path` open: a rename or a move from elsewhere saves what is typed here first. */
export function useOpenFileToSaveBlock(path: string | null, saveFirst: () => Promise<boolean>, isEditing = false): void {
  const latest = useRef({ path, saveFirst, isEditing })
  latest.current = { path, saveFirst, isEditing }
  useEffect(() => holdOpenFileBlock(() => latest.current), [])
}
