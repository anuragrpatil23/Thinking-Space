// The app's pages as the shell loads them, moved out of App.tsx unchanged (2026-12-18).
// The two homes are the first screen, so they are the only pages in the entry (AppRoutesBlock).
import { lazy } from 'react'
import { preloadableComponentBlock } from '@/components/lego_blocks/units/PreloadableComponentBlock'

// Everyday pages the first screen never shows. Out of the startup bundle (see
// docs/contracts/STARTUP-PERFORMANCE.md), and fetched as soon as the app is
// idle after first paint, so opening one is still immediate.
export const ThinkingSpace = preloadableComponentBlock(() => import('@/pages/ThinkingSpace'))
export const NewThought = preloadableComponentBlock(() => import('@/pages/NewThought'))
export const ThinkingOrganizer = preloadableComponentBlock(() => import('@/pages/ThinkingOrganizer'))
export const Settings = preloadableComponentBlock(() => import('@/pages/Settings'))
export const Schedules = preloadableComponentBlock(() => import('@/pages/Schedules'))
export const PRELOADED_PAGES = [ThinkingSpace, NewThought, ThinkingOrganizer, Settings, Schedules]

// Heavy / rarely-used pages — lazy loaded (code-split into separate chunks)
export const ReadingPage = lazy(() => import('@/components/orchestrators/ReadingOrch'))
export const VaultGraph = lazy(() => import('@/pages/VaultGraph'))
export const HomeSection = lazy(() => import('@/pages/HomeSection'))
export const WebullPage = lazy(() => import('@/personal_extension/pages/WebullPage'))
