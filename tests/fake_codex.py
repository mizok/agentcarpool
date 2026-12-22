#!/usr/bin/env python3
"""Stand-in for `codex exec` in tests: speaks the --json event stream and writes the -o reply file.

Prompt keywords trigger side effects: MAKEFILE writes a result and some hidden scratch work,
MAKEIMG drops an image where the real image tool would. Every call is appended to $FAKE_CODEX_LOG.
"""
import json
import os
import sys
import uuid
from pathlib import Path

args = sys.argv[1:]
with open(os.environ["FAKE_CODEX_LOG"], "a") as f:
    f.write(" ".join(args) + "\n")
prompt = sys.stdin.read()
out = Path(args[args.index("-o") + 1])
thread = args[2] if args[:2] == ["exec", "resume"] else str(uuid.uuid4())

print(json.dumps({"type": "thread.started", "thread_id": thread}), flush=True)
print(json.dumps({"type": "turn.started"}), flush=True)
if "MAKEFILE" in prompt:
    Path("files/made.txt").write_text("result")
    Path("files/.scratch").mkdir(exist_ok=True)
    Path("files/.scratch/layer.png").write_text("scratch")
if "MAKEIMG" in prompt:
    d = Path(os.environ["CODEX_HOME"]) / "generated_images" / thread
    d.mkdir(parents=True, exist_ok=True)
    (d / "img.png").write_text("png")
print(json.dumps({"type": "item.completed", "item": {"type": "agent_message", "text": "Working on it"}}), flush=True)
out.write_text("echo: " + prompt.splitlines()[-1])
print(json.dumps({"type": "turn.completed"}), flush=True)
