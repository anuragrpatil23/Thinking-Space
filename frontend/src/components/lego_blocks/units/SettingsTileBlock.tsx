import type { ComponentType } from 'react'
import { cn } from '@/lib/utils'
import { SETTINGS_TONE_TILE_CLASS_BLOCK, type SettingsToneBlock } from '@/components/lego_blocks/units/settingsPagesBlock'

/** A page's icon on Settings' phone list: white on a filled square of its tone, as iOS Settings draws them. */
export function SettingsTileBlock({ icon: Icon, tone }: { icon: ComponentType<{ className?: string }>; tone: SettingsToneBlock }) {
  return (
    <span className={cn('flex h-[29px] w-[29px] shrink-0 items-center justify-center rounded-[7px] text-white', SETTINGS_TONE_TILE_CLASS_BLOCK[tone])} aria-hidden>
      <Icon className="h-[17px] w-[17px]" />
    </span>
  )
}
