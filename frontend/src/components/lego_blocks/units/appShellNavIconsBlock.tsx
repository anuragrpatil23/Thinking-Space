// The app shell's rail icons and brand glyph, moved out of App.tsx unchanged (2026-12-18).
import type { ComponentType } from 'react'
import {
  TreeView as PhosphorTreeView,
  MagnifyingGlass as PhosphorMagnifyingGlass,
  type Icon as PhosphorIcon,
} from '@phosphor-icons/react'
import treeOfLifeLogo from '@/assets/tree-of-life-logo.jpg'
import { APP_ICON_URL_BLOCK } from '@/services/lego_blocks/units/appNameBlock'

export type NavIcon = ComponentType<{ className?: string }>

function phosphorNavIcon(Icon: PhosphorIcon): NavIcon {
  return function PhosphorNavIcon({ className }: { className?: string }) {
    return <Icon className={className} weight="regular" />
  }
}

export function NewNoteNavIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 3H8a5 5 0 0 0-5 5v8a5 5 0 0 0 5 5h8a5 5 0 0 0 5-5v-4" />
      <path d="M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .505-.853z" />
    </svg>
  )
}

export const OrganizerNavIcon = phosphorNavIcon(PhosphorTreeView)
export const SearchNavIcon = phosphorNavIcon(PhosphorMagnifyingGlass)

export const ToolsNavIcon = ToolsShapesNavIcon

export function ToolsShapesNavIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg
      viewBox="-1 -1 26 26"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M12 3.2 L15.9 9.95 L8.1 9.95 Z" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <circle cx="17.5" cy="17.5" r="3.5" />
    </svg>
  )
}

/** A tab's `iconText` (`f9`), drawn where the others have a glyph. */
export function TextNavIcon({ text, className = 'h-4 w-4' }: { text: string; className?: string }) {
  return (
    <span aria-hidden="true" className={`${className} inline-flex items-center justify-center text-label font-medium leading-none tracking-tight`}>
      {text}
    </span>
  )
}

export function AppBrandGlyph({ className = 'h-[14px] w-[14px]' }: { className?: string }) {
  return (
    <img
      src={APP_ICON_URL_BLOCK ?? treeOfLifeLogo}
      alt=""
      aria-hidden="true"
      draggable={false}
      className={`${className} ${APP_ICON_URL_BLOCK ? 'object-contain' : 'rounded-full object-cover'}`}
    />
  )
}
