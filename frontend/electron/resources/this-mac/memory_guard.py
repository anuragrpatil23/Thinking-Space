#!/usr/bin/env python3
"""Makes room when programs fill this Mac's memory, and tells the Claude sessions whose jobs it is about.

On 2026-12-24 two such jobs grew to 250 GB on a Mac with 137 GB, and it crashed.
Every 5 seconds: do all programs together ask for more memory than the Mac has? Then the local
model is stopped, and if that is not enough the newest large Python job that a Claude session
started; when there is none, the newest other large program one started. Nothing else is ever stopped, and no app.
It knows whose job it is by CLAUDE_CODE_SESSION_ID, which a job started with `nohup` keeps.
On and off: Settings, This Mac. How it works and how to try it safely: docs/reference/blocks/this-mac.md.
"""
import ctypes, json, os, signal, socket, subprocess, sys, time, uuid
from pathlib import Path

EVERY = 5                                          # seconds
FULL = float(os.environ.get("GUARD_FULL", 1.0))    # what programs ask for, as a share of the memory
JOB_GB = float(os.environ.get("GUARD_JOB_GB", 8))  # a smaller job is not what fills it
ONLY = [int(p) for p in os.environ.get("GUARD_ONLY_PID", "").split(",") if p]  # for a try: no other job is ever looked at
MODEL = os.environ.get("GUARD_MODEL", "")          # the launchd job of the local model, when one is linked in Settings
MODEL_GB = 25                                      # room it needs to come back
MODEL_REST = float(os.environ.get("GUARD_MODEL_REST", 600))  # seconds there must have been room before it does
STOPPED_MODEL = Path.home() / ".thinking-space/this-mac/stopped-model"  # there while the guard keeps it stopped
SESSIONS = Path.home() / ".claude/sessions"
GB = 1e9

libc = ctypes.CDLL("/usr/lib/libSystem.B.dylib", use_errno=True)
libc.mach_host_self.restype = ctypes.c_uint32
HOST = libc.mach_host_self()


def log(*words):
    print(time.strftime("%Y-%m-%d %H:%M:%S"), *words, flush=True)


def sysctl(name, kind=ctypes.c_uint64):
    value = kind()
    size = ctypes.c_size_t(ctypes.sizeof(value))
    if libc.sysctlbyname(name.encode(), ctypes.byref(value), ctypes.byref(size), None, ctypes.c_size_t(0)):
        raise OSError(ctypes.get_errno(), name)
    return value


class VmStatistics(ctypes.Structure):  # vm_statistics64, mach/vm_statistics.h
    _pack_ = 4
    _fields_ = [(n, ctypes.c_uint32) for n in ("free", "active", "inactive", "wired")] + \
        [(n, ctypes.c_uint64) for n in ("zero_fill", "reactivations", "pageins", "pageouts", "faults", "cow", "lookups", "hits", "purges")] + \
        [(n, ctypes.c_uint32) for n in ("purgeable", "speculative")] + \
        [(n, ctypes.c_uint64) for n in ("decompressions", "compressions", "swapins", "swapouts")] + \
        [(n, ctypes.c_uint32) for n in ("compressor", "throttled", "external", "internal")] + \
        [("in_compressor", ctypes.c_uint64)]


class Swap(ctypes.Structure):  # xsw_usage
    _fields_ = [("total", ctypes.c_uint64), ("avail", ctypes.c_uint64), ("used", ctypes.c_uint64), ("page", ctypes.c_uint32), ("encrypted", ctypes.c_int)]


class Rusage(ctypes.Structure):  # rusage_info_v2, up to what is needed
    _fields_ = [("uuid", ctypes.c_uint8 * 16)] + [(n, ctypes.c_uint64) for n in (
        "user", "system", "idle_wakeups", "interrupt_wakeups", "pageins", "wired", "resident", "footprint", "started", "exited",
        "child_user", "child_system", "child_idle", "child_interrupt", "child_pageins", "child_elapsed", "read", "written")]


MEMORY = sysctl("hw.memsize").value
PAGE = sysctl("hw.pagesize").value


def asked():
    """What all programs ask for, also what macOS has squeezed together or moved to the disk."""
    vm = VmStatistics()
    count = ctypes.c_uint32(ctypes.sizeof(vm) // 4)
    if libc.host_statistics64(HOST, 4, ctypes.byref(vm), ctypes.byref(count)):
        raise OSError("the memory cannot be read")
    return (vm.internal + vm.wired + vm.in_compressor) * PAGE + sysctl("vm.swapusage", Swap).used


def usage(pid):
    """(bytes, when it began); the bytes are the footprint, which counts the graphics memory that `ps` leaves out."""
    info = Rusage()
    return (info.footprint, info.started) if libc.proc_pid_rusage(pid, 2, ctypes.byref(info)) == 0 else (0, 0)


def command(pid):
    """The program, its words and its environment."""
    mib = (ctypes.c_int * 3)(1, 49, pid)  # KERN_PROCARGS2
    size = ctypes.c_size_t(1 << 20)
    raw = ctypes.create_string_buffer(size.value)
    if libc.sysctl(mib, 3, raw, ctypes.byref(size), None, ctypes.c_size_t(0)) or size.value < 4:
        return "", [], {}
    data = raw.raw[:size.value]
    count = int.from_bytes(data[:4], sys.byteorder)
    program, rest = data[4:].split(b"\0", 1)
    parts = [p.decode("utf8", "replace") for p in rest.lstrip(b"\0").split(b"\0")]
    return program.decode("utf8", "replace"), parts[:count], dict(p.split("=", 1) for p in parts[count:] if "=" in p)


def pids():
    found = (ctypes.c_int * 20000)()
    return [p for p in found[:max(0, libc.proc_listallpids(found, ctypes.sizeof(found)))] if p > 1]


def is_python(program):
    return os.path.basename(program).lower().startswith("python")


def is_left_alone(program):
    """An app that a session opened with `open` carries the session's mark too, as Thinking Space does after a ship; so does Claude Code."""
    return "/Applications/" in program or program.startswith("/System/") or os.path.basename(program) == "claude"


def large_jobs():
    """The large jobs that Claude sessions started, the newest first: (pid, began, bytes, its words, session id).

    The Python ones; only when there is none, any other program (node, a browser for tests).
    The newest is the one to end: an older one has more work in it and was fine until this one came."""
    python, other = [], []
    for pid in ONLY or pids():
        size, began = usage(pid)
        if size >= JOB_GB * GB:
            program, words, env = command(pid)
            # Python first: Apple's own stands inside Xcode.app.
            if env.get("CLAUDE_CODE_SESSION_ID") and (is_python(program) or not is_left_alone(program)):
                (python if is_python(program) else other).append((pid, began, size, words, env["CLAUDE_CODE_SESSION_ID"]))
    return sorted(python or other, key=lambda job: -job[1])


def stop(pid, began):
    """Asked to end first; ended after five seconds if it did not. A number that another program got meanwhile is left alone."""
    for sign, wait in ((signal.SIGTERM, 5), (signal.SIGKILL, 10)):
        if usage(pid)[1] != began:
            return True
        try:
            os.kill(pid, sign)
        except ProcessLookupError:
            return True
        until = time.time() + wait
        while time.time() < until and usage(pid)[1] == began:
            time.sleep(0.2)
    return usage(pid)[1] != began


def short(words):
    text = " ".join([os.path.basename(w) if w.startswith("/") else w for w in (words[1:] if not words or is_python(words[0]) else words)] or ["python"])
    text = " ".join(text.split())
    return text if len(text) <= 90 else text[:89] + "…"


WHO = "Memory guard on this Mac (automatic, not the person you work for): "
FULL_MAC = f"the programs on this Mac together were asking for more than its {MEMORY / GB:.0f} GB, which crashes it."
WATCH = "Watch it with `footprint -p <pid>` (ps leaves out graphics memory)."


def said_stopped(job, stopped):
    pid, _, size, words, _ = job
    return (f"{WHO}{'I stopped' if stopped else 'I could not stop'} the job \"{short(words)}\" (pid {pid}) that this session started. "
            f"It was using {size / GB:.0f} GB, and {FULL_MAC} It was the newest large job. "
            f"Do not start it again as it was: make it smaller, and run one at a time. {WATCH}")


def said_watch_out(job, made_room):
    pid, _, size, words, _ = job
    return (f"{WHO}watch out for your job \"{short(words)}\" (pid {pid}). It is still running and uses {size / GB:.0f} GB, but {FULL_MAC} "
            f"I made room by stopping {made_room}. If the memory fills again, your job may be the next one I stop: "
            f"save what it has if you can, and start nothing large beside it. {WATCH}")


def launchctl(*words):
    return subprocess.run(["/bin/launchctl", *words], capture_output=True, text=True, timeout=60).returncode == 0


def model_runs():
    return launchctl("print", f"gui/{os.getuid()}/{MODEL}")


def stop_model():
    """Through launchd, because the program that looks after the model would start it again at once."""
    if not MODEL or not model_runs():
        return False
    STOPPED_MODEL.parent.mkdir(parents=True, exist_ok=True)
    STOPPED_MODEL.touch()
    launchctl("bootout", f"gui/{os.getuid()}/{MODEL}")
    until = time.time() + 20
    while model_runs() and time.time() < until:
        time.sleep(0.5)
    log("stopped the local model" if not model_runs() else "COULD NOT STOP the local model")
    return not model_runs()


room_since = None


def bring_model_back(wanted):
    """Only a model that the guard stopped, and only when there has been room for it for a while."""
    global room_since
    if not MODEL or not STOPPED_MODEL.exists():
        return
    if wanted + MODEL_GB * GB > FULL * MEMORY * 0.95:
        room_since = None
        return
    room_since = room_since or time.time()
    if time.time() - room_since < MODEL_REST:
        return
    room_since = None
    if not model_runs() and not launchctl("bootstrap", f"gui/{os.getuid()}", str(Path.home() / f"Library/LaunchAgents/{MODEL}.plist")):
        return log("the local model did not start again; tried again later")
    STOPPED_MODEL.unlink()
    log("the local model is back")


def session(sid):
    """What Claude Code keeps of a session that is open, or None."""
    for file in SESSIONS.glob("*.json"):
        try:
            d = json.loads(file.read_text())
            if d.get("sessionId") == sid and usage(d["pid"])[1]:
                return d
        except (OSError, ValueError, KeyError):
            continue
    return None


def tell(sid, text):
    """Into the session's inbox (code.claude.com/docs/en/cross-session-messaging, "The session's inbox socket").

    It arrives as a message from another program, never as the person's words, and cannot answer a question the session asks. True when it got there."""
    found = session(sid)
    if not found or not found.get("messagingSocketPath"):
        return log("NOT TOLD: the session is closed or has no inbox", sid)
    line = {"msgV": 1, "msg_id": str(uuid.uuid4()), "type": "user", "priority": "next", "message": {"role": "user", "content": text}}
    for wait in (2, 10, 0):
        try:
            with socket.socket(socket.AF_UNIX) as inbox:
                inbox.settimeout(10)
                inbox.connect(found["messagingSocketPath"])
                inbox.sendall(json.dumps(line).encode() + b"\n")
            log("told", found.get("name") or sid)
            return True
        except OSError as error:
            why = error
            time.sleep(wait)
    log("NOT TOLD:", found.get("name") or sid, why)


told_at = {}


def warn(jobs, made_room):
    """Those still running; one job at most every ten minutes."""
    for job in jobs:
        key = job[:2]
        if time.time() - told_at.get(key, 0) > 600:
            told_at[key] = time.time()
            tell(job[4], said_watch_out(job, made_room))


def look():
    """One look. True when something was stopped."""
    wanted = asked()
    if wanted < FULL * MEMORY:
        bring_model_back(wanted)
        return False
    if stop_model():
        warn(large_jobs(), "the local model")
        return True
    jobs = large_jobs()
    if not jobs:
        return False
    pid, began, size, words, sid = newest = jobs[0]
    stopped = stop(pid, began)
    log("stopped" if stopped else "COULD NOT STOP", pid, f"{size / GB:.1f} GB of {wanted / GB:.0f} asked for", short(words), sid)
    tell(sid, said_stopped(newest, stopped))
    warn(jobs[1:], f"a newer one, \"{short(words)}\"")
    return True


def main():
    if sys.argv[1:] == ["now"]:
        print(f"asked for {asked() / GB:.1f} GB of {MEMORY / GB:.1f}; acts at {FULL * MEMORY / GB:.0f}")
        if MODEL:
            print("local model:", "running" if model_runs() else "stopped by the guard" if STOPPED_MODEL.exists() else "not running")
        for pid, _, size, words, sid in large_jobs():
            print(f"large job: {size / GB:.1f} GB, {short(words)} (pid {pid}), {(session(sid) or {}).get('name', sid)}")
        return
    log(f"watching; acts when {FULL * MEMORY / GB:.0f} GB are asked for")
    while True:
        try:
            pause = 3 if look() else EVERY
        except Exception as error:  # it must go on watching
            log("error:", repr(error))
            pause = 30
        time.sleep(pause)


if __name__ == "__main__":
    main()
