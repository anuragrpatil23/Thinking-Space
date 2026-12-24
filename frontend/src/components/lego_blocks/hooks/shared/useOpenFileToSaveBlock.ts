import { useEffect, useRef } from 'react'

import { holdOpenFileBlock } from '@/services/lego_blocks/units/openFilesBlock'

/** This page has `path` open: a rename or a move from elsewhere saves what is typed here first. */
export function useOpenFileToSaveBlock(path: string | null, saveFirst: () => Promise<boolean>): void {
  const latest = useRef({ path, saveFirst })
  latest.current = { path, saveFirst }
  useEffect(() => holdOpenFileBlock(() => latest.current), [])
}
