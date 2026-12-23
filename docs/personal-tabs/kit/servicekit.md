# ServiceKit: the web, keys, mail, and data that fetches itself

Everything a tab gets from outside this device. Asking an AI is [AIKit](aikit.md).

Everything here comes from the one import, whatever kit it is in: `import { … } from '@/components/kit'`. The other kits, and which piece answers which need: [the map](../KIT.md).

On this page: [Data the tab fetches by itself](#data-the-tab-fetches-by-itself), [The web, once](#the-web-once), [Keys and sign-ins](#keys-and-sign-ins), [Mail](#mail), [The tab's own engine](#the-tabs-own-engine).

## Data the tab fetches by itself

For a tab whose data comes from somewhere else. The tab says what it keeps up to date, which site it
asks, how often, and how to save one answer. Everything else comes with it: what is due, one request
at a time to a site (whichever tab asks), trying again, Stop, records in the vault so a second device
does not fetch the same thing, the line and the sheet, and the switch in Settings.

```ts
// weatherSyncOrch.ts, a file of its own: the app loads it without the tab's pages
const weatherSync = defineTabSyncOrch<City>({
  tab: 'weather',
  words: { things: ['city', 'cities'] },
  things: () => loadTabThingsOrch(cities),
  data: [{
    id: 'forecast', label: 'Forecast', about: 'Seven days ahead', site: 'api.open-meteo.com', every: 'six-hours',
    async update(city) {
      const rows = forecastRows(await fetchTabWebJsonOrch(forecastUrl(city)))
      await appendTabLogRowsOrch(daysOf(city.id), rows)
      return `${rows.length} days`
    },
  }],
})
export default weatherSync
```

Then `sync: () => import('./…SyncOrch')` in `tab.tsx`, and
`sidebarFooter={<TabSyncLineBlock sync={weatherSync} />}` on the workspace. `starter-weather` is this, working.

**Show what is in the vault, never what `update` returned.** The tab then opens at once, works
offline, and shows what another device fetched.

| Piece | What it does |
|---|---|
| `defineTabSyncOrch` | Declares the sync (`TabSyncDefinitionBlock`) and gives a `TabSyncBlock`. `things` is read again before each check. `keep: 'this-device'` keeps the records off the vault, for what is only true on this computer. `words.lists` splits the person's own things from others only watched (`yours: false` on a thing). |
| `TabSyncEachBlock` | One kind of `data`, fetched for each thing: `id` (names its record's file: do not change it later), `label`, `about`, `site`, `every` (`'daily'`, `'six-hours'`, `'weekly'`, `'monthly'`, `{ minutes: 30 }`, `'on-demand'`), `update(thing, ctx)`. When needed: `covers` (which things it is for), `needs` (kinds that must be in first), `paceMs`, `limitMs` (five minutes), `version` (raise it when what is saved changes shape), `anywhere: true` (the site lets web pages read it, so it works outside the desktop app). |
| `TabSyncJobBlock` | The same with `job: true`: fetched once, for no thing (a feed, an account). `update(ctx)`. |
| `TabSyncFetchBlock` | What `update` is told: `signal`, which ends on Stop or when it takes too long, and `byHand`, true when the person asked just now. |
| `TabSyncAnswerBlock` | What `update` gives back: nothing, a few words for the sheet ("3 new days"), or `{ outcome: 'no-new' }`. A failure is thrown, in words the person can read. |
| `SyncNotCoveredBlock`, `SyncNeedsYouBlock`, `SyncAwayBlock` | Throw these when it is not a failure: the source has nothing for this thing (asked again in a month); it needs the person, as a sign-in does (not tried again until they ask); the source is out of reach from here just now (nothing is recorded). |
| `TabSyncLineBlock` | The sidebar's last line and its sheet, filled in from the sync. `extraTabs` adds tabs of your own to the sheet. While it is on screen the sync keeps going, and a thing added in the tab is fetched at once. |
| `useTabSyncBlock` | The sync's state, live, where a page itself needs it (when a kind of data last came in). |

The two pieces the line is made of, for something that is not a sync:

| Piece | What it does |
|---|---|
| `SyncLineBlock` | The sidebar's last line (put it in `sidebarFooter` on `TabWorkspaceBlock`): a dot of `tone` (a `SyncToneBlock`: `busy`, `bad`, `due`, `good`, `idle`), a few words (`text`, `title`), one button (`action`: `label`, `title`, `disabled`, `spinning`, `onClick`), a thin progress line (`share`, 0 to 1, or `null`). `open` and `onOpenChange` hold the sheet; `sheet(anchor, close)` draws it, normally a `SyncPanelBlock`. Say the time when all is well ("Synced 5:12 PM"), else what needs doing. |
| `SyncPanelBlock` | The sheet: `anchor` and `onClose` from the line, a `headline` with its `tone` and a `sub` line, `progress` while a run goes (`null` otherwise) with `stop`, optional `tabs` (`label`, `options`, `value`, `onChange`) and one `action` beside them. Then `rows` (`SyncRowBlock[]`), `notices`, and `recent` (`heading`, `empty`, `groups` as `SyncRecentGroupBlock[]`: what came in, newest first). `children` replaces the rows and recent, for a tab of the sheet with its own content. |
| `SyncRowBlock` | One kind of data: `label`, `about` (what it is and how often it runs), `status` (a time, or "Fetching AAPL"), `busy`, `spinning`, `failures` (`key`, `label`, `error`; folded under "N failed"), `run` (fetch this one now). Show `marks` (`SyncMarkBlock[]`, one per thing it covers: `key`, `title`, `state` of `fresh`, `due`, `never`, `failed`, `waiting`, `working`) while they are few enough to tell apart, else `share` (`fresh`, `failed`, `total`) as one bar. |

## The web, once

| Piece | What it does |
|---|---|
| `fetchTabWebTextOrch` | Reads a public web address; returns a `TabWebAnswerBlock` `{ status, body, ok }`. |
| `fetchTabWebJsonOrch` | The same, parsed as JSON; throws on a failed status. |
| `fetchTabWebBytesOrch` | The same, as bytes, for a file: a `TabWebBytesBlock` `{ status, ok, bytes, contentType }`. Check `ok` first: a failed download's bytes are the site's error page. Hand the bytes to a reader: `readTabZipOrch(tabId, { bytes })`. Nothing is written. The desktop app stops a download over 100 MB; in a browser, only sites that allow it answer. *Not yet proven: no tab here uses it.* |
| `printTabWebPageOrch` | Keeps a public web page as a PDF: `await printTabWebPageOrch(url, { userAgent? })` → its bytes. The page's scripts do not run and nothing loads from another site, so it suits documents and articles, not web apps. Desktop app only; throws elsewhere. *Not yet proven: no tab here uses it.* |

## Keys and sign-ins

Every secret in the app is typed in one place: Settings ▸ Accounts. A tab that needs one gives
`accounts: () => import('./…AccountsOrch')`; the file default-exports a component that returns rows
only, with no `SettingsGroupBlock` around them. The app lists them under "Used by your tabs". Each
row opens the tab's own `DialogBlock`, where the key is typed, replaced or removed. On a device that
cannot keep the key, return nothing. The tab's settings page can say the sign-in is in Accounts.

| Piece | What it does |
|---|---|
| `ConnectionRowBlock` | One sign-in: `mark` (`{ letter: 'W' }` draws a letter tile), `name`, one `line` of who or what ("Key ending …7Qa2", never the key), `status` (`'connected'`, `'saved'`, `'not-set'`, `'not-answering'`, `'refused'`), `addLabel` for one not set yet ("Add key"), and `onOpen`. |
| `SecretFieldBlock` | A key or token, with `useTabSecretBlock`. |
| `useTabSecretBlock` | One key for one site: `useTabSecretBlock(tabId, name, host)` → `{ saved, hint, host, available, save, clear }` (a `UseTabSecretBlock`). The page never reads the value. Desktop app only. |
| `requestWithTabSecretOrch` | A request made by the app with that key. Write `{{secret}}` where the key goes, in a header or the query. Only https, only to the key's own site. |
| `readTabSecretStatusOrch`, `readTabMailStatusOrch` | Whether the key (`{ saved, hint, host }`) or the mail login (`{ saved, address, host }`) is there, outside a screen: for a sync that must say "sign in first" (`SyncNeedsYouBlock`). |

## Mail

| Piece | What it does |
|---|---|
| `useTabMailLoginBlock` | The tab's mail login: `useTabMailLoginBlock(tabId)` → `{ saved, address, host, available, busy, login(address, password, host?), forget }` (a `UseTabMailLoginBlock`). `login` connects once to prove it and keeps it only then; `host` defaults to `imap.gmail.com` (use a Gmail app password). The page never reads the password back. Pair with `SecretFieldBlock`. Desktop app only. |
| `fetchTabMailOrch` | `await fetchTabMailOrch(tabId, { search, since, unreadOnly, extensions, withText, limit, skipIds })` (a `TabMailQueryBlock`) → a `TabMailFetchBlock`: `{ messages, more, tooLarge }`, each a `TabMailMessageBlock` `{ id, date, from, subject, labels, read, attachments: [{ name, type, bytes }], text?, htmlText? }`. `withText` gives both the plain part (`text`) and the HTML part as text (`htmlText`): some senders print a figure only in the HTML. `skipIds` leaves out messages the tab already holds, before downloading. Read-only: fetching never marks mail read. `search` is Gmail's search syntax on Gmail. Oldest first, at most 200 MB a fetch: when `more`, fetch again. Nothing is written: save attachments with `saveTabFilesOrch`. |
| `listTabMailLabelsOrch` | `await listTabMailLabelsOrch(tabId)` → the labels the person made (folders elsewhere), sorted, without INBOX and system ones. Ask at each fetch to search every label under a parent, so a new label needs no change. *Not yet proven: no tab here uses it.* |
| `markTabMailOrch` | `await markTabMailOrch(tabId, ids, { read?, label?, unlabel? })` → `{ marked, missing }`. Marks messages a fetch gave read or unread, and adds a label of the person's own (Gmail; made if missing). `unlabel` swaps: with `label`, it takes that other label off once the new one is on; alone it is refused. Never deletes, moves or sends; system labels are refused. *Not yet proven: no tab here uses it.* |

## The tab's own engine

| Piece | What it does |
|---|---|
| `useTabEngineBlock` | The tab's own main-process code, for the rare thing no page can do: `useTabEngineBlock<Calls>(tabId)` → `{ available, engine, does, turnOn, turnOff }` (a `UseTabEngineBlock`). `engine` is null until the person says yes. Read [ENGINES.md](../ENGINES.md) before writing one. *Not yet proven: no tab here uses it.* |
