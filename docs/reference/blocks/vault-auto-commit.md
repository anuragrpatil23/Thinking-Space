# Auto-commit and push

`autoCommitOrch.ts` (rules: `autoCommitRulesBlock.ts`, state for each folder on this computer: `autoCommitStateBlock.ts`). Off by default, desktop only, in the one window that has the background work.

- The git bridge knows only `add -A`, so one file cannot be left out, and what was added cannot be taken out again. That is why a large or secret-looking new file is looked for **before** `add -A`, and holds the whole snapshot back. A folder that `git status` names as a whole is listed by the app; the vault's listing leaves out names with a dot, so the usual ones are asked for by name, and the rest is seen after `add -A`, before the commit.
- `.gitignore` gets a line only when a person presses "Keep it off GitHub".
- "Quiet" is the save time of the changed files, so another window, an agent or Obsidian counts too.
- One timer, for the next of the two times or the end of the quiet wait. A push that fails is not tried again before the next time.
