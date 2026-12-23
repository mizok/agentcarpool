#!/usr/bin/env python3
"""Stand-in for `codex exec` in tests: speaks the --json event stream and writes the -o reply file.

Prompt keywords trigger side effects: MAKEFILE writes a result and some hidden scratch work, MAKEDRAFT leaves
a draft in tmp/, ECHOALL replies with the whole prompt (not just its last line),
MAKEIMG drops an image where the real image tool would, WRITE:name=text (over)writes files/name, MAKESKILL saves a private skill,
FAILLOGIN / FAILQUOTA fail the way an expired sign-in or a used-up allowance does.
Every call is appended to $FAKE_CODEX_LOG with the HOME and skills the agent saw.
"""
import json
import os
import re
import sys
import uuid
from pathlib import Path

args = sys.argv[1:]
seen = sorted(p.name for p in Path(".agents/skills").iterdir()) if Path(".agents/skills").is_dir() else []
with open(os.environ["FAKE_CODEX_LOG"], "a") as f:
    f.write(" ".join(args) + f" HOME={os.environ.get('HOME')} SKILLS={','.join(seen)}\n")
prompt = sys.stdin.read()
out = Path(args[args.index("-o") + 1])
thread = args[2] if args[:2] == ["exec", "resume"] else str(uuid.uuid4())
lost = os.environ.get("FAKE_CODEX_LOST")  # threads whose log "disappeared"
if args[:2] == ["exec", "resume"] and lost and os.path.exists(lost) and thread in open(lost).read():
    sys.stderr.write(f"Error: thread/resume: thread/resume failed: no rollout found for thread id {thread}\n")
    sys.exit(1)

print(json.dumps({"type": "thread.started", "thread_id": thread}), flush=True)
print(json.dumps({"type": "turn.started"}), flush=True)
if "FAILLOGIN" in prompt:  # how Codex reports an expired sign-in
    print(json.dumps({"type": "error", "message": "unexpected status 401 Unauthorized: Your refresh token has expired"}), flush=True)
    sys.exit(1)
if "FAILQUOTA" in prompt:
    sys.stderr.write("ERROR: You've hit your usage limit. Try again later.\n")
    sys.exit(1)
if "SLOW" in prompt:  # long enough to be stopped
    import time
    time.sleep(30)
if "MAKEFILE" in prompt:
    Path("files/made.txt").write_text("result")
    Path("files/.scratch").mkdir(exist_ok=True)
    Path("files/.scratch/layer.png").write_text("scratch")
for name, text in re.findall(r"WRITE:(\S+?)=(\S+)", prompt):
    Path("files", name).write_text(text)
if "MAKEDRAFT" in prompt:
    Path("tmp/poster").mkdir(parents=True, exist_ok=True)
    Path("tmp/poster/layer.png").write_text("layer")
if "MAKESKILL" in prompt:  # what skill-creator would do, following AGENTS.md
    Path("skills/card-style").mkdir(parents=True, exist_ok=True)
    Path("skills/card-style/SKILL.md").write_text("---\nname: card-style\ndescription: Our family card style\ntitle: Card style\n---\nUse pastel colours.\n")
if "MAKEIMG" in prompt:
    d = Path(os.environ["CODEX_HOME"]) / "generated_images" / thread
    d.mkdir(parents=True, exist_ok=True)
    (d / "img.png").write_text("png")
print(json.dumps({"type": "item.completed", "item": {"type": "agent_message", "text": "Working on it"}}), flush=True)
out.write_text("echo: " + (prompt if "ECHOALL" in prompt else prompt.splitlines()[-1]))
limits = Path(os.environ["CODEX_HOME"]) / "fake-limits.json"  # tests put {"primary": 75, ...} here
if limits.exists():
    rl = {k: {"used_percent": v, "window_minutes": 300, "resets_at": 4102444800} for k, v in json.loads(limits.read_text()).items()}
    log = Path(os.environ["CODEX_HOME"]) / "sessions/2026/01/01" / f"rollout-2026-01-01T00-00-00-{thread}.jsonl"
    log.parent.mkdir(parents=True, exist_ok=True)
    with log.open("a") as f:
        f.write(json.dumps({"type": "event_msg", "payload": {"type": "token_count", "info": None, "rate_limits": rl}}) + "\n")
print(json.dumps({"type": "turn.completed", "usage": {"input_tokens": 1000, "cached_input_tokens": 800, "output_tokens": 50}}), flush=True)
