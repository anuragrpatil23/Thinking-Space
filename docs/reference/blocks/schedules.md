# Schedules

Part of the [key blocks reference](README.md). **Open when:** touching scheduled runs, their notices, catching up after a sleep, or waking the Mac.

## Who does what

- `frontend/electron/src/lego_blocks/schedulerProvisionBlock.ts`: at every start of the app and every save, copies the runner to `~/.thinking-space/scheduler/` and writes one launchd plist per schedule. It never reloads a schedule whose plist did not change, because a reload ends a run that is going on. It loads one that launchd lost.
- `frontend/electron/resources/scheduler/runner.mjs`: does every run, from launchd, from catch-up and from Run now, with the app open or closed. Its parts: `schedulerStateBlock.mjs` (state and locks), `scheduleTimesBlock.mjs` (when something is due, pure), `schedulerNotifyBlock.mjs` (Telegram and ntfy). A new part must be added to `RUNNER_SIBLING_MODULES`; a test fails when it is not.
- `frontend/electron/src/lego_blocks/scheduleSaveIpcBlock.ts`: `schedules:save`. The person is asked in main's own dialog when what a schedule runs is new or changed (`scheduleConsentBlock.ts`; [network-and-programs.md](../../contracts/security/network-and-programs.md)).
- `frontend/electron/src/lego_blocks/pmsetWakeBlock.ts`: asks macOS to wake the Mac a minute before a run. `pmset` changes its queue only for root, so for an ordinary app this fails with a warning and the run waits until the Mac wakes.

## Rules, each from a fault that was reproduced

- **A time is done once.** It is written down as done (`lastScheduledSlot`) before the run starts, and looked at again under the schedule's lock. launchd and catch-up both come for a time missed in a sleep.
- **launchd cannot be trusted with the hour.** After the Mac changes time zone launchd keeps the old one until a restart. It then comes hours late, for a time catch-up has done, and is turned away. Catch-up reads the time zone afresh, so runs are at most about seven minutes late. This holds for schedules at times of the day only: a window schedule is not caught up, so after such a move it may not start until the Mac is restarted.
- **After a sleep launchd brings what was missed at once, in any order.** The end of a window that comes while a window is open is an older one's and stops nothing; the runner reads the clock itself. A run that slept from one window into the next is ended and started again by its own runner, because launchd starts nothing that still runs.
- **What cannot be written down is not run**, or a full disk would repeat it every five minutes. The same when what was done is there and cannot be read (`readStateToChange`): taken for empty, every schedule would be run again.
- **A lock belongs to a living runner**, however long it runs. The lock of a dead one is cleared at once.
- **A run that was cut off is told, not repeated.** How far it came is not known. The end of its window stops nothing either: the number of the process may belong to another program by then.
- **A run that cannot be started is told**, and holds up none of the others that catch-up has to do.
- **Every run ends.** After ten minutes, or at the end of its window (the runner reads the clock itself), it is asked to stop, and ended ten seconds later. A window run that answers with exit 143 ended as asked and is no failure. What it left running in the background does not hold it open.
- **Catch-up does the last missed time only**, and none from before the schedule was last saved.
- **A notice is sent again only when it certainly did not arrive**: never reached, or refused. After a silence it is not, since it may have come. Text Telegram refuses as Markdown goes again as plain text.
- **Telegram hears only of what went wrong, and once when it works again** (`failureTold` in the state): no message means that all is well. Talking with Claude through the bot is gone (2026-12-26); the start takes its agent off.

`frontend/tests/schedulerRunner.test.ts` runs the real runner in a made-up home folder with a stand-in network and clock. Add a case there; never try on real schedules.

To run a schedule by hand use Run now. `launchctl kickstart` counts as launchd and is turned away when the last time is done.
