# Where the kit's pieces came from

**Open when:** you want to know which file a piece is in, and what it was first made for.

The kit's frame, visual parts and boards began in the app owner's two workspaces, F9 (markets) and si-research, whose code is private. They were moved to shared files under general names so that those two and every personal tab use the same ones. si-research now runs on the shared frame and sidebar too.

| Piece | File | First used by |
|---|---|---|
| the frame and its behaviour | `frontend/src/components/lego_blocks/integrations/WorkspaceShellBlock.tsx`, `frontend/src/components/lego_blocks/hooks/useWorkspaceShellBlock.ts` | F9's workspace |
| the sidebar | `frontend/src/components/lego_blocks/units/ui/WorkspaceSidebarBlock.tsx` | F9's sidebar of views and businesses |
| panels, labels, segmented control, fact rows | `frontend/src/components/lego_blocks/units/ui/WorkspacePartsBlock.tsx` | every F9 page |
| the month strip | `frontend/src/components/lego_blocks/units/ui/MonthStripBlock.tsx` | F9's Study, Noticed and Gaps |
| the wide panel to look at something in (`wide`) | `frontend/src/components/lego_blocks/units/ui/SidePanelBlock.tsx` | F9's company rows |
| the canvas (move, zoom, small map) | `frontend/src/components/lego_blocks/units/ui/FreeformCanvasBlock.tsx`, `frontend/src/components/lego_blocks/units/ui/BoardSheetBlock.tsx` | F9's gap boards |
| the boards' palette and hand font | `frontend/src/components/lego_blocks/units/ui/boardPaletteBlock.ts` | F9's gap boards |
| a board that is the whole page | `frontend/src/components/lego_blocks/units/ui/BoardPageBlock.tsx` | F9's and si-research's record pages |
| the linked board and its layout | `frontend/src/components/lego_blocks/units/ui/LinkedBoardBlock.tsx`, `frontend/src/services/lego_blocks/units/linkedBoardLayoutBlock.ts` | si-research's project board |
| the inspector | `frontend/src/components/lego_blocks/units/ui/InspectorPanelBlock.tsx` | si-research's record panel beside its board |
| the record panel and the markdown text | `frontend/src/components/lego_blocks/units/ui/RecordPanelBlock.tsx`, `frontend/src/components/lego_blocks/units/ui/MarkdownTextBlock.tsx` | si-research's experiment pages |

When a tab needs something F9 or another tab already has under its own name, move that piece and give it a general name ([KIT.md](../../personal-tabs/KIT.md#adding-a-piece-to-the-kit)). Do not write a second one.
