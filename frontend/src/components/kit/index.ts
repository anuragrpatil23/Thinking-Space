// THE KIT: everything a personal tab is built from, in five parts.
//
//   import { TabPageBlock, DataTableBlock } from '@/components/kit/UIKit'
//   import { useTabRecordsBlock, tabField } from '@/components/kit/DataKit'
//
// A tab imports from the five, from `react`, from `lucide-react` (icons) and from its own folder.
// Nothing else. `npm run tabs:check` enforces that.
// docs/personal-tabs/KIT.md is the map: what to use for what, and which of the five has it.
//
// This file hands all five on under the address the kit had first, so tabs written with
// '@/components/kit' keep working. New code names the kit; `npm run kit:imports -- <folder>` rewrites a folder.
//
// Adding to the kit: write the piece where the architecture contract puts it
// (docs/contracts/CODE-ARCHITECTURE.md), export it under its real name from the one kit whose docs
// page describes it, and give it a row there. A test fails until all three agree. A piece imports its
// parts by their own path, never from a kit: taking one kit must not load the others.
//
// These are the only barrel files in the app. They exist because "one place to look"
// is what stops an agent rebuilding what is already here.
export * from './UIKit'
export * from './DataKit'
export * from './DocumentKit'
export * from './ServiceKit'
export * from './AIKit'
