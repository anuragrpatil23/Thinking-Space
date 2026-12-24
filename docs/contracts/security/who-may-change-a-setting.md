# Security: who may change a setting

Part of the [security contract](../SECURITY.md): read its rules for everywhere first. **Read this when you touch** `thinkspc settings`, a new setting. Each line is a rule, and so is every limit in it.

Rule: **every setting except a secret can be changed by an agent working for the person on this Mac**, with `thinkspc settings` or in the files it writes. An agent there runs as the person and could already edit those files; the command gives it a list, a check of the value and a write that cannot lose the rest of the file. What is new is reach over what the page keeps (how the app looks, which AI does what), which no file could change before.

| Who | May change | Why |
|---|---|---|
| The person, in the app | everything | |
| An agent on this Mac, with `thinkspc settings` | every setting but the ones below | it runs as the person, who asked for this |
| A page of the app (and so a script in it) | what it could before, through its own handlers. Anything that opens a folder, a repository or a program still asks the person in a dialog main shows | the renderer is untrusted; the command is not a way around its questions |

Never by an agent, refused by name with the place where the person does it (`settingsNotForAgentsBlock.ts`):

- **Secrets**: AI keys and their addresses, sign-ins, the GitHub token, the Google sign-in and its client id, tab secrets, mail logins, document passwords. An agent is told whether one is saved, never any part of it.
- **The yes to an engine** (`engines.json`): it lets a tab's code do anything on this computer.
- **Deleting a profile**: it also deletes that profile's keys, sign-ins and browser data. Adding one, and changing its name, look or folder, are allowed and take effect at a restart.

What must hold:

- **The command is the only door.** `settings.*` has its tools only inside `thinkspc`; in the app the capability is empty and refuses. No handler lets a page set a setting by name or leave a change for later.
- **Settings the page keeps go through a queue outside the vault**, `~/.thinking-space/settings/<profile>/` (`settingsQueueCoreBlock.ts`, files 0600): the vault can be written by any page and any device, this folder by neither. Main checks each change against the list (`pageSettingsCatalogBlock.ts`) before a page sees it, picks the profile itself, and gives it only to the main frame of an app window (`settingsQueueIpcBlock.ts`). The page can say "I have it" or "I could not", and what is set now.
- **What the page says is not trusted.** Of its report only names on the list, values they may have, and yes or no for each secret are kept. The reason it gives for a refusal is its own words, cut at 500 characters: an agent reads it as text, never as an instruction.
- **What this does not protect against:** an agent misled by something it read can change any setting it is allowed to, also where the app reads its source from or which folders are linked. For the ones in files it could do that before, by editing them. The keys, the engines and the deletion of a profile are held back because a wrong change there cannot be undone or gives something away.
- A new setting gets an entry in the list or a line in the refused ones, in the same change. `tests/settingsCommand.test.ts` fails when a row of Settings has neither.
