#!/bin/bash
# Kahpoo's one-step setup on a Mac, from the folder you cloned. Safe to run again: accounts, PINs, settings and the
# agent's sign-in stay as they are; it only adds what's missing. It asks before signing in, running the sandbox check
# (Claude's takes one agent turn) and installing the service, and never puts Kahpoo on the internet by itself.
#   ./install.sh            set up, or check and repair an existing setup
#   ./install.sh --dry-run  show what it would do, change nothing
set -euo pipefail
cd "$(dirname "$0")"
DRY=0
[[ "${1:-}" == "--dry-run" ]] && DRY=1

say()  { printf '\n\033[1m%s\033[0m\n' "$*"; }
run()  { echo "  \$ $*"; if [[ $DRY == 0 ]]; then "$@"; fi; }
ask()  { local a=""; read -r -p "  $1 " a 2>/dev/null </dev/tty || true; echo "${a:-$2}"; }
stop() { printf '\n\033[31m%s\033[0m\n' "$*"; exit 1; }
cfg()  { python3 -c "import sys; sys.argv = ['x']; sys.path.insert(0, '.'); import server; print(server.$1)"; }

[[ "$(uname)" == Darwin ]] || stop "This installer is for macOS. Elsewhere, follow the manual steps in README.md."
command -v python3 >/dev/null || stop "python3 is missing. Run: xcode-select --install"
python3 -c 'import sys; sys.exit(sys.version_info < (3, 9))' || stop "Kahpoo needs Python 3.9 or newer."
[[ $DRY == 1 ]] && say "Dry run: nothing will change."

say "1/6  Which AI does the work?"
AGENT="$(cfg AGENT)"
if ! grep -qs '^AGENT=' "$(cfg DATA)/.env"; then  # not chosen yet
  pick="$(ask "codex or claude? [codex]" codex)"
  [[ "$pick" == codex || "$pick" == claude ]] || stop "Please answer codex or claude."
  AGENT="$pick"
fi
echo "  $AGENT"
if [[ "$AGENT" == claude ]]; then BIN="$(cfg CLAUDE)"; HOW="curl -fsSL https://claude.ai/install.sh | bash   (https://code.claude.com)"
else BIN="$(cfg CODEX)"; HOW="npm install -g @openai/codex   (https://developers.openai.com/codex)"; fi
command -v "$BIN" >/dev/null || stop "$BIN isn't installed. Install it, then run ./install.sh again:
  $HOW"

say "2/6  The address people will open"
URL="$(cfg PUBLIC_URL)"
if [[ "$URL" == http://127.0.0.1* ]]; then
  guess=""
  if command -v tailscale >/dev/null; then
    guess="$(tailscale status --json 2>/dev/null | python3 -c 'import json,sys; print("https://" + json.load(sys.stdin)["Self"]["DNSName"].rstrip("."))' 2>/dev/null || true)"
  fi
  if [[ -n "$guess" ]]; then URL="$(ask "Use $guess ? [Enter = yes, or type another]" "$guess")"
  else
    echo "  Tailscale gives your Mac an HTTPS address family can reach from anywhere: https://tailscale.com/download"
    URL="$(ask "HTTPS address (Enter to set it later):" "")"
  fi
fi
echo "  ${URL:-(later: until it is set, invite links only work on this Mac)}"

say "3/6  Folders and settings"
args=(init --agent "$AGENT")
[[ -n "$URL" && "$URL" != http://127.0.0.1* ]] && args+=(--public-url "$URL")
run python3 server.py "${args[@]}"

say "4/6  Sign the AI in (its own sign-in, separate from yours)"
if [[ "$AGENT" == claude ]]; then signed() { CLAUDE_CONFIG_DIR="$(cfg CLAUDE_HOME)" "$BIN" auth status >/dev/null 2>&1; }
else signed() { CODEX_HOME="$(cfg CODEX_HOME)" "$BIN" login status >/dev/null 2>&1; }; fi
if signed; then echo "  already signed in"
elif [[ $DRY == 1 ]]; then echo "  would ask to sign in"
else
  [[ "$(ask "Sign in now? It opens your browser. [Y/n]" y)" =~ ^[Yy] ]] || stop "Kahpoo needs a signed-in AI. Run ./install.sh again when ready."
  if [[ "$AGENT" == claude ]]; then CLAUDE_CONFIG_DIR="$(cfg CLAUDE_HOME)" "$BIN" auth login
  else CODEX_HOME="$(cfg CODEX_HOME)" "$BIN" login; fi
  signed || stop "Still not signed in. Run ./install.sh again to retry."
fi

say "5/6  Check the sandbox (each person's files stay out of the others' reach)"
if [[ $DRY == 1 ]]; then echo "  would run: python3 server.py check-sandbox"
else
  if [[ "$AGENT" == claude ]]; then
    [[ "$(ask "Claude's check runs one short agent turn (a little usage). Run it? [Y/n]" y)" =~ ^[Yy] ]] \
      || stop "Kahpoo won't be started until the sandbox check has passed."
  fi
  python3 server.py check-sandbox || stop "The sandbox check failed (above). Kahpoo was not started: fix that first."
fi

say "6/6  Start Kahpoo when the Mac starts"
if [[ $DRY == 1 ]]; then echo "  would run: python3 server.py install-service"
else
  [[ "$(ask "Install it as a service? It replaces any Kahpoo service already on this Mac. [Y/n]" y)" =~ ^[Yy] ]] || stop "Not installed. To try it in this window: python3 server.py"
  python3 server.py install-service
  PORT="$(cfg PORT)"
  up=0
  for _ in $(seq 20); do curl -fsS -m 2 -o /dev/null "http://127.0.0.1:$PORT/sw.js" && { up=1; break; }; sleep 0.5; done
  [[ $up == 1 ]] || stop "Kahpoo didn't start (nothing answers on port $PORT). See the end of kahpoo.log."
fi

say "Checking everything"
if [[ $DRY == 1 ]]; then echo "  would run: python3 server.py doctor --no-sandbox"
else python3 server.py doctor --no-sandbox || stop "Something isn't right yet (FAIL above)."; fi

if [[ $DRY == 0 && "$(python3 -c "import sys; sys.argv=['x']; sys.path.insert(0,'.'); import server; print(len(server.load_cfg()) if server.USERS_FILE.exists() else 0)")" == 0 ]]; then
  say "Your own account"
  id="$(ask "An ID for you (lowercase letters, e.g. dad):" "")"
  if [[ -n "$id" ]]; then
    name="$(ask "Your name as shown in the app:" "$id")"
    lang="$(ask "Language, en or zh-TW? [zh-TW]" zh-TW)"
    python3 server.py invite "$id" "$name" --lang "$lang"
    python3 server.py user "$id" --owner >/dev/null
    echo "  Open the link above on your phone to set your PIN. Invite others the same way: python3 server.py invite <id> <name>"
  fi
fi

say "Done here."
URL="$(cfg PUBLIC_URL)"
if [[ "$URL" != http://127.0.0.1* ]]; then
  echo "  To let family reach it from anywhere (this puts it on the internet, behind each person's PIN):"
  echo "    tailscale funnel --bg $(cfg PORT)"
fi
echo "  Check on it any time:  python3 server.py doctor"
