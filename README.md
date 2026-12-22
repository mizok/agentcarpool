<p align="center"><img src="icon.png" width="112" alt="agentcarpool logo"></p>

# Agentcarpool

**Along for the ride: let family and friends use the AI on your computer.**

[繁體中文](README.zh-TW.md)

![Three screens: pick your name, chat with the helper and get a finished invitation card, the conversation list](docs/screens-en.png)

## What is this?

You may already use an AI tool like [Codex](https://developers.openai.com/codex) on your computer. It doesn't just answer questions: it actually **does things**, like making images, writing documents and building spreadsheets.

The catch: the people you'd share it with can't type commands, and they aren't sitting at your computer.

Agentcarpool puts a chat page in front of it. Family or friends open a web address on their own phone, **types like they're texting**, and Agentcarpool does the job and sends the result back in the chat.

The name says it: your AI tool is running anyway, so let the people around you ride along in the empty seats.

## What can they ask for?

- "Make an invitation card for the birthday party" → a finished image
- "Write a letter to our landlord about the broken water heater" → a letter ready to send
- A photo of some receipts, "put the amounts in a spreadsheet" → an Excel file
- A photo, "make the background white" → the edited photo
- "Plan this week's dinners, we have chicken and cabbage" → a 7-day menu

## What is it like for them?

1. You send them an **invite link**. They open it and choose their own **6-digit PIN**
2. From then on they open the address, **tap their name and enter their PIN** (the same phone remembers them)
3. They type, attach a photo or a file if they like, and tap Send
4. Agentcarpool shows "Working". They can leave and check back later
5. Finished files appear in the chat; one tap opens or downloads them

Nothing to install. Any browser works: phone, tablet or computer.

## Teaching Agentcarpool

- **Things to remember about me**: tap the account icon at the top and write down what Agentcarpool should always keep in mind, like "keep answers short" or "my daughter Lily is 6". It reads this before every request.
- **Their own special tools**: save something they do often as their own tool, in either of two ways:
  - type `/` in the message box, pick **New special tool**, and describe what to remember
  - just say "from now on, when I say 'make a label', do it like this"

  Next time they type `/` to pick it, and they can delete it there too.
- **Special tools for everyone**: whoever runs Agentcarpool puts them on the computer. Everyone can use them; nobody else can change or delete them (see Common questions).

What each person asks Agentcarpool to remember, and their own special tools, stay theirs: nobody else can see or use them.

## Everyone's things stay separate

- Each person has **their own PIN, their own conversations and their own files**
- In the web app you can't see your partner's chats, and they can't see yours
- While working for someone, Agentcarpool **can only touch that person's own folder**. It can't reach anything else on your computer
- It can **search the web** for up-to-date information, but it can't download files or install software

> To be clear: everything is stored on your computer, so you, as its owner, can still open the files on the disk. "Separate" means people can't see each other's things, not that the computer's owner can't.

## What you need

| | |
| --- | --- |
| A Mac | Desktop or laptop; it needs to stay on. Agentcarpool keeps it from going to sleep (a laptop has to be plugged in for that) |
| [Codex](https://developers.openai.com/codex) | The AI helper itself. Needs a paid ChatGPT plan or an OpenAI API key. [Claude Code](https://code.claude.com/) works too, see below |
| [Tailscale](https://tailscale.com/) | Free. Lets them reach your home computer from anywhere, encrypted |

The Python that comes with your Mac is enough. Nothing else to install.

## Setup (about 15 minutes)

Type the commands below in the Mac's **Terminal** app (search for "Terminal" in Spotlight). Each step says what it does.

**1. Download agentcarpool**

```sh
git clone https://github.com/mizok/agentcarpool.git ~/agentcarpool
cd ~/agentcarpool
```

This creates an `agentcarpool` folder in your home folder. Run the rest of the commands from inside it.

**2. Let people reach it from outside**

Install [Tailscale](https://tailscale.com/download) and sign in, then run:

```sh
tailscale funnel --bg 8765
```

The first time, it may show a link asking you to turn on "Funnel". Follow it. When it's done you'll see **your Agentcarpool address**, something like `https://your-mac.xxxx.ts.net`. Write it down.

**3. Create the settings**

```sh
python3 server.py init --public-url https://your-mac.xxxx.ts.net
```

Use the address from step 2. This creates the folders it needs and sets Agentcarpool up so it can only touch its own folders.

**4. Sign Agentcarpool in to Codex**

```sh
CODEX_HOME="$PWD/codex-home" codex login
```

This is **a separate sign-in just for Agentcarpool**, apart from the Codex you use yourself. Your own settings and plugins are never available to anyone else.

**5. Check that Agentcarpool is properly fenced in**

```sh
python3 server.py check-sandbox
```

Every line should say `PASS`. If any says `FAIL`, don't open it to anyone yet; please [open an issue](https://github.com/mizok/agentcarpool/issues).

**6. Start it, and have it start by itself after a restart**

```sh
python3 server.py install-service
```

**7. Invite people**

```sh
python3 server.py invite mom Mom --lang en
```

- `mom` is the **account ID**: only you use it, in commands; nobody else ever sees it. Lowercase letters, then lowercase letters, digits, `_` or `-`
- `Mom` is the **name shown on screen**: any language is fine (`奶奶`, `Mamá`…); it's what they tap when they sign in
- `--lang en` makes Agentcarpool reply in English (`--lang zh-TW` for Traditional Chinese)

It prints a link. **Send it to that person** by text or any chat app. The link works once, to set their own PIN.

> ⚠️ Don't open someone else's link yourself: whoever opens it first sets that account's PIN.

Done! From now on everyone just opens your Agentcarpool address.

## Handy commands

Run these from the `~/agentcarpool` folder.

| To… | Run |
| --- | --- |
| Invite someone new | `python3 server.py invite grandma Grandma --lang en` |
| Reset a forgotten PIN | run `invite` for them again; name and language are kept: `python3 server.py invite grandma` |
| Restart Agentcarpool | `launchctl kickstart -k gui/$(id -u)/local.agentcarpool` |
| Check Agentcarpool is fenced in | `python3 server.py check-sandbox` |
| Make yourself the owner (never paused when the account runs low) | `python3 server.py user your-id --owner` |
| See who used how much | `python3 server.py usage` |

Once you're the owner, the account menu also has **People**: invite someone, rename someone, or make a fresh invite link (for a forgotten PIN) right on the page, no commands needed.
| Watch the log | `tail -f agentcarpool.log` |

## Common questions

### 🔑 Accounts and PINs

<details>
<summary><b>Someone forgot their PIN?</b></summary>

Run `invite` for them again and send the new link so they can choose a new PIN.

Their conversations and files stay; their other devices are signed out.

</details>

<details>
<summary><b>What if someone keeps guessing PINs?</b></summary>

Ten wrong PINs within 15 minutes pause sign-in for that account for 15 minutes.

</details>

<details>
<summary><b>How many conversations are kept?</b></summary>

Up to **20** per person. When the list is full, Agentcarpool asks them to pick a few to delete.

Deleting a conversation never deletes the files it made.

</details>


### 💰 Cost and quota

<details>
<summary><b>Does it cost anything?</b></summary>

Agentcarpool is free. The cost is Codex: everyone's use counts against the account you signed Agentcarpool in with.

> Check your provider's terms before sharing one subscription with other people, or sign in with an API key and pay for what you use.

</details>

<details>
<summary><b>How do I keep everyone from using up my quota?</b></summary>

There's an account gate. When the account passes one of these, everyone except the owner is paused and told when they can come back:

| Window | Pauses at | Environment variable |
| --- | --- | --- |
| 5 hours | 60% | `GATE_5H` |
| Weekly | 70% | `GATE_WEEK` |

How much each request used goes to `usage.jsonl` (never the conversation itself); `python3 server.py usage` sums it up.

</details>


### 🧩 Special tools

<details>
<summary><b>How do I add special tools for everyone?</b></summary>

1. Put a [skill](https://developers.openai.com/codex/skills) folder in `codex-home/skills/`
2. It shows up for everyone who types `/` in the message box
3. For a friendly name, copy `skill-labels.example.json` to `skill-labels.json` and edit it

Only you can add them, from the computer; neither Agentcarpool nor the people using it can change that folder.

> ⚠️ Read any skill you download before installing it: Agentcarpool follows its instructions.

</details>

<details>
<summary><b>Where are the tools people create themselves?</b></summary>

In each person's `users/<id>/workspace/skills/`, visible only to them.

</details>


### 💻 The computer

<details>
<summary><b>What happens when the computer is off or asleep?</b></summary>

Agentcarpool can't be reached for a while and the page shows "Reconnecting…". It picks up again when the computer wakes.

</details>

<details>
<summary><b>Does Agentcarpool know about recent things?</b></summary>

Yes. Its own knowledge stops at some point, but when something needs current information (news, prices, opening hours), it searches the web and tells you where the answer came from.

</details>

<details>
<summary><b>Windows or Linux?</b></summary>

Only tested on a Mac. Linux might work, but the fencing and thumbnail parts are written for macOS.

</details>

<details>
<summary><b>After upgrading Codex or Claude Code?</b></summary>

Run `python3 server.py check-sandbox` again (prefix `AGENT=claude` when using Claude) and make sure it's still all `PASS`.

</details>


### 🤖 Using Claude

<details>
<summary><b>Can it use Claude instead of Codex?</b></summary>

Yes, with [Claude Code](https://code.claude.com/) and a paid Claude plan:

```sh
python3 server.py init                       # creates claude-home/
CLAUDE_CONFIG_DIR="$PWD/claude-home" claude auth login
echo "AGENT=claude" >> .env
AGENT=claude python3 server.py check-sandbox # must be all PASS; runs one short real turn
```

Then restart Agentcarpool. To go back, remove the `AGENT=claude` line.

</details>

<details>
<summary><b>What's different with Claude?</b></summary>

| | Codex | Claude |
| --- | --- | --- |
| Images | ✅ Built in | ❌ Draws with code: cards, posters and charts are fine; photo-like pictures and illustrations aren't, and it says so |
| Special tools | ✅ | ✅ Same format, used as they are |
| Quota per request | Less | More: Claude Code reads a long built-in brief every time |
| Account gate | Codex's percentages | Claude's own 5-hour and weekly percentages |

Conversations started under one agent can't be continued by the other; they start fresh. `CLAUDE_MODEL` picks a model.

</details>


## For technical readers

<details>
<summary>Security design, files, development</summary>

### Security design

- **Sandbox**: Codex runs with a [permission profile](https://developers.openai.com/codex/permissions) that denies reading the whole filesystem and allows back only the signed-in person's workspace plus the system paths tools need, with local networking off. `check-sandbox` verifies it can't read your home folder, other people's folders, `users.json`, `auth.json` or session logs, and can't reach the network. Permission profiles are a beta Codex feature.
- **Separate `CODEX_HOME`**: points to `codex-home/`, so plugins, MCP servers and settings in `~/.codex` are never loaded. Codex memories are off.
- **None of your personal extras**: Agentcarpool runs with `HOME` set to the person's workspace, so the skills in your `~/.agents/skills` don't show up; plugins and app connectors synced from the ChatGPT account (`plugins`, `apps`) are switched off in the config, because connectors act on that account outside the sandbox. `check-sandbox` checks these too.
- **Private skills**: the agent writes skills to `skills/` in its workspace; before every job the server copies them to `.agents/skills/` (where Codex looks, and which its sandbox won't let the agent write). Shared skills live in `codex-home/skills/`, read-only to the agent.
- **With Claude Code** (`AGENT=claude`): `CLAUDE_CONFIG_DIR` points to `claude-home/` and only those settings load (`--setting-sources user`, `--strict-mcp-config`, hooks off), so `~/.claude` stays yours. Permissions run in `dontAsk` mode with prompts off: file tools may read only the workspace (`blockReadsOutsideWorkingDirectories`) and edit only inside it, `users.json` and both agent folders are denied, WebFetch is off. Commands run in Claude Code's sandbox with no network and no unsandboxed fallback. Only the tools a job needs are enabled (no subagents, schedules or workflows). What the agent leaves in `.claude/` or a `CLAUDE.md` is deleted before the next job. `HOME` stays yours because the login lives in the macOS keychain. No API keys or tokens are passed to either agent.
- **AGENTS.md is rebuilt for every job** from the template plus "things to remember about me" (kept outside the workspace in `users/<id>/prompt.md`), so edits the agent makes to it don't stick.
- **No secrets at rest**: PINs are salted PBKDF2 (200k iterations), device tokens SHA-256, invite codes single-use.
- **Listens on 127.0.0.1 only**: your tunnel is the only way in.
- **Web search**: Codex's built-in search runs on OpenAI's servers, not over your computer's network, so the sandbox doesn't block it; Agentcarpool can look things up and open pages. The risk: misled by instructions hidden in a file, it could put **that person's own** data into a search query or URL (other people's data and your computer stay out of reach). `AGENTS.md` tells it not to follow instructions found in files and not to put private details into searches. If you don't want search, add `web_search = "disabled"` at the top of `codex-home/config.toml`.
- **Limits**: a 6-digit PIN is household-grade; the sign-in page shows the people's names; the agent can still make mistakes inside that person's workspace (such as overwriting a file), and its `AGENTS.md` asks it to check first.

### Files

```
server.py            the whole server and command line (Python standard library only)
index.html           the whole web app (English or Chinese from the browser language)
templates/           AGENTS.md per language, Codex config template
docs/                README screenshots
tests/               end-to-end tests
--- created at runtime, never committed ---
users.json           accounts: names, languages, PIN and device hashes
users/<id>/          convs/ (one JSON per conversation), prompt.md (things to remember),
                     workspace/ (files/, tmp/, skills/, AGENTS.md)
codex-home/          Agentcarpool's Codex config, login, skills (shared by both agents) and session logs
claude-home/         with AGENT=claude: its settings and session logs (login in the keychain)
```

Set `AGENTCARPOOL_DATA=/some/folder` to keep all runtime data outside the repo. `DEFAULT_LANG` sets the language for accounts without one.

### Development

```sh
python3 -m unittest discover -s tests -v
```

The tests start a real server with a fake agent (`tests/fake_codex.py`, `tests/fake_claude.py`), so they need neither agent nor an account.

</details>

## License

[MIT](LICENSE): free to use, change and share.
