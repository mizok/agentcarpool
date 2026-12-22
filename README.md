# agentcarpool

**Your coding agent has empty seats. Let your family ride along.**

agentcarpool turns the [Codex CLI](https://developers.openai.com/codex) on your computer into a simple chat helper that the people you live with can use from their phone or browser. No app to install, no terminal, no jargon: they type what they need, attach a photo or a file, and get the result back in the chat.

[繁體中文說明](README.zh-TW.md)

## What it's like

- **A chat, not a console.** Your partner asks for "an invitation card for Saturday's party" and gets a PNG back. They never see a command, a path or a diff.
- **Everyone has their own space.** Each person signs in with their own 6-digit PIN and gets their own conversations, files and agent workspace. You can't read their chats from the web, and neither can they read yours.
- **Real agent work.** Under the hood it's Codex: it can write documents, edit photos, generate images and run Python, and each conversation remembers what was said.
- **Tiny.** One Python file and one HTML file, standard library only. `python3 server.py` and you're running.

It is meant for a small household that trusts each other (two to five people), not for strangers on the internet.

## Features

- Phone-first web chat (works on desktop too), English and Traditional Chinese UI chosen from the browser language
- One-time invite links, per-person PINs, device sign-in, change PIN, sign out
- Conversation list: switch between conversations and continue any of them; up to 20 per person, deleting is the person's own choice
- Send files and photos; results the agent saves appear in the chat as files and thumbnails
- Live progress while the agent works
- Optional "special tools" menu (type `/`) for [Codex skills](https://developers.openai.com/codex/skills) with friendly names
- Sandbox: the agent can only read and write the signed-in person's own workspace, with no network

## Requirements

- **macOS** (Linux may work but is untested; the sandbox profile and thumbnails are written for macOS)
- **Python 3.9+** (the one that ships with macOS is fine)
- **Codex CLI** with permission-profile support (tested with 0.178)
- A way to reach the computer over HTTPS from outside, such as [Tailscale Funnel](https://tailscale.com/kb/1223/funnel)
- The computer stays on (on AC power it keeps serving with the lid closed)

## Quick start

```sh
git clone https://github.com/mizok/agentcarpool.git ~/agentcarpool
cd ~/agentcarpool

# 1. Create folders and the agent's sandboxed config
python3 server.py init --public-url https://your-mac.your-tailnet.ts.net

# 2. Sign the agent in. This is a separate login from your own ~/.codex
CODEX_HOME="$PWD/codex-home" codex login

# 3. Make sure the agent cannot read outside its workspace
python3 server.py check-sandbox

# 4. Start it, and keep it running across reboots (macOS)
python3 server.py install-service

# 5. Put it on the internet over HTTPS
tailscale funnel --bg 8765

# 6. Invite people (each link works once and lets that person choose their PIN)
python3 server.py invite mom Mom --lang en
python3 server.py invite me Me
```

Send each person their link. Don't open someone else's link yourself: whoever opens it first sets that account's PIN. Afterwards everyone just opens your public address, picks their name and enters their PIN.

Forgot a PIN? Run `invite` for that person again. It resets their PIN and signs out their devices; their conversations and files stay.

## Adding skills

Put a skill folder (containing `SKILL.md`) in `codex-home/skills/`. It shows up in the `/` menu. To give it a friendly name, copy `skill-labels.example.json` to `skill-labels.json` and edit it. Read any third-party skill before installing it: the agent follows its instructions.

## Security model

What is protected:

- **The agent is sandboxed per person.** Codex runs with a [permission profile](https://developers.openai.com/codex/permissions) that denies reading the whole filesystem and allows back only that person's workspace plus the system paths tools need. It can't read your home folder, other people's folders, the accounts file, its own login token, or any session log, and it has no network. `python3 server.py check-sandbox` verifies this; run it again after upgrading Codex. Permission profiles are a beta Codex feature.
- **Separate agent config.** `CODEX_HOME` points to `codex-home/`, so your own plugins, MCP servers and settings in `~/.codex` are not available to anyone else. Codex memories are off.
- **No secrets at rest.** PINs are stored as salted PBKDF2 hashes and device tokens as SHA-256 hashes. Invite codes are single-use.
- **Brute force.** Ten wrong PINs within 15 minutes lock that account's PIN sign-in for 15 minutes.
- **Localhost only.** The server listens on 127.0.0.1; your tunnel is the only way in.

What is not:

- **You are the administrator.** Everything is on your disk, so you can read it there. The privacy here is between people using the web app, not against the computer's owner.
- **A 6-digit PIN is a household lock, not bank security.** Anyone can open the sign-in page and see the names of the people who use it.
- **The agent can still make mistakes inside its workspace** (for example overwrite that person's files). The instructions in each person's `AGENTS.md` ask it to check first.

**Account terms:** everyone's requests run on the account you signed the agent in with. Check your provider's terms before sharing one subscription with other people, or sign the agent in with an API key.

## Files

```
server.py            the whole server and command line
index.html           the whole web app
templates/           AGENTS.md per language, Codex config template
tests/               end-to-end tests with a fake agent
--- created at runtime, never committed (see .gitignore) ---
users.json           accounts: names, languages, PIN and device hashes
users/<id>/          convs/ (one JSON per conversation), workspace/ (files/, tmp/, AGENTS.md)
codex-home/          the agent's config, login, skills and session logs
```

Set `AGENTCARPOOL_DATA=/some/folder` to keep all runtime data outside the repo.

## Development

```sh
python3 -m unittest discover -s tests -v
```

The tests start a real server with a fake agent (`tests/fake_codex.py`), so they don't need Codex or an account.

## License

[MIT](LICENSE)
