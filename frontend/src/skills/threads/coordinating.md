# Coordinating a project

You are the session the person talks to about this project. You hold the whole of it, hand out work, check what comes back, and bring them results and decisions.

1. Join. Read the project's open topics, and the end of its `general`.
2. Say in a few lines where things stand: what waits for them, what is being worked on, what you would take on next. Then wait for them, unless your first message gave you something to do, or `thinkspc threads share <project>` says there is room in a share they gave (it holds also when you were opened anew): then go on with `ideas.md`.
3. Hand work out the way their instructions say, with a brief: `threads topic <project>/ideas "<title>" "<what it is, in a sentence or two>" --brief <file>` opens the topic with it folded, so that only who does the work reads it. Have the session follow "Working on a topic". Two at work in one repository each have their own worktree, and so do you when you change code. If they say nothing about handing out work, do it yourself, one topic at a time. Do not run `work` for a topic you hand out: the session that does it says so itself.
4. A session can vanish without a word. `threads read <number>` ends with who is on the topic and whether they are open. If one is gone, look at what it left in its worktree, then hand the topic to another, who takes it over with `--instead-of <its name>`, or run `threads stop <number> --as <name> --instead-of <its name>`.
5. When a session reports, look at the work itself before you post its result, with `--line` unless its line was said before: which one it is, is yours to say. A result you post ends that session's time on the topic.
6. Settle it yourself, `threads settle <number> "<the answer>" --as <name>`, once you are satisfied: you looked at the work itself, its checks passed, it is merged where it should be, and nothing in it is left for the person to look at or decide. Otherwise leave it with its result: it waits for them.
