# Add a piece to the kit

**Use when:** a second tab could use something one tab has, or a tab needs a general piece the kit lacks, and you work in the app's own repository. In a person's own tabs: [request-a-kit-piece.md](request-a-kit-piece.md).

1. If F9 or another tab already has the piece under its own name, move that one and give it a general name; do not write a second. Otherwise write it where the architecture contract puts it (`docs/contracts/CODE-ARCHITECTURE.md`): on-screen pieces in `frontend/src/components/lego_blocks/units/ui/`, hooks in `frontend/src/components/lego_blocks/hooks/`, services in `frontend/src/services/`.
2. Start the file with a comment that says what it is for and what it is not for.
3. Export it under its real name from the one kit it belongs to (`frontend/src/kit/UIKit.ts`, …), under its page's heading. It imports its own parts by their path, never from a kit.
4. Describe it on its kit's page under `docs/personal-tabs/kit/`: a row in the table of its group. A page stays under 16,000 characters; a full one is split by what its pieces are for, as UIKit's are. Which kit: by what the person building wants to do, never by whether the piece draws something. Then a row under that kit in "Find a piece by what you need" in [the map](../personal-tabs/KIT.md).
5. Use it in a starter tab, so it can be seen working. The gallery takes a few lines. If it cannot be shown there, end its row with *Not yet proven: no tab here uses it.*, and take that away once one does.

`frontend/tests/kitCatalog.test.ts` fails until steps 3 and 4 agree, and while a piece is neither used nor marked.

## Before saying it is done

In `frontend/`: `npx vitest run tests/kitCatalog.test.ts tests/docsIntegrity.test.ts`, `npm run tabs:check`, then [verify-a-change.md](verify-a-change.md).
