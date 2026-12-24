# Add a new page or route

**Use when:** the app itself (for everyone) needs a new page. For a page for one person, build a personal tab instead.

For a page that is for one person (a tracker, a log, a dashboard of their own things), do not
add a route: build a personal tab ([build-a-personal-tab.md](build-a-personal-tab.md)). This file is for pages of the app itself.

1. Create `frontend/src/pages/<Name>.tsx` — thin: mounts `<NameOrch />`.
2. Create `components/orchestrators/<Name>Orch.tsx` following
   `agents/TEMPLATES/ORCHESTRATOR_TEMPLATE.md`.
3. Declare the page in `components/lego_blocks/units/appPagesBlock.ts` and add its
   `<Route path="..." element={...} />` in `AppRoutesBlock.tsx`, alongside the existing ones. If it
   belongs in the side rail, add it to `PRIMARY_NAV_ITEMS` (`appShellPartsBlock.ts`).
4. Check the route works in the web app (`npm run dev`), and in the desktop app once shipped. Never a development Electron ([verify-a-change.md](verify-a-change.md)).

**Before calling it done:** run the checks in [verify-a-change.md](verify-a-change.md).
