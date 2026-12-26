import { useSyncExternalStore } from 'react'
import { readUpdateReadyBlock, subscribeUpdateReadyBlock, type UpdateReadyStateBlock } from '@/services/lego_blocks/integrations/updateReadyBlock'

/** Whether a newer version of the app lies ready, or the app is restarting for it. */
export const useUpdateReadyBlock = (): UpdateReadyStateBlock => useSyncExternalStore(subscribeUpdateReadyBlock, readUpdateReadyBlock)
