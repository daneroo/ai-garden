# Restoring my original Claude Code settings

On **2026-08-31** my entire Claude Code user configuration was deliberately
moved out of its live locations to put the install at a clean-slate /
fresh-install state (for a course run-through). Nothing was deleted — it was
**moved**, and the archive below is the only surviving copy.

## Where the archive is

```
~/agent-config-backup-2026-08-31/
```

That directory contains its own **`RESTORE.md`**, which is the authoritative,
tested procedure — it was run end to end once, verified, and the reset
re-applied. This file is just a pointer plus the current state of play.

The fastest path is to tell Claude:

> Restore my Claude config from ~/agent-config-backup-2026-08-31/RESTORE.md

## Read this before you touch anything

`~/.claude.json` holds configuration *and* login identity. A **running** Claude
Code session keeps that file in memory and rewrites it every few minutes, so any
edit you make to it while a session is live **will be silently overwritten**.

- Moving the files back (items 1–5) is safe at any time.
- Editing `~/.claude.json` to restore `mcpServers` requires **no Claude Code
  session running at all**. Quit fully — every window, tab, and terminal
  session — then run it from a plain shell.

**Auth was never touched.** OAuth lives in the macOS login keychain under
service `Claude Code-credentials`, and the identity keys stay in
`~/.claude.json`. Restoring requires no re-authentication, and nothing in the
archive contains a login token.

## What's in the archive

The tree under `Users/daniel/` mirrors the original absolute paths exactly.

| Archive path | Restores to | What it is |
|---|---|---|
| `Users/daniel/.claude/settings.json` | `~/.claude/settings.json` | Main settings: `model: opus`, `effortLevel: medium`, `tui: fullscreen`, `skipDangerousModePermissionPrompt`, `agentPushNotifEnabled`, `voiceEnabled`, the `SessionStart` hook, and `enabledPlugins: gopls-lsp` |
| `Users/daniel/.claude/CLAUDE.md` | `~/.claude/CLAUDE.md` | Global user memory. It was **0 bytes** — empty, but it existed |
| `Users/daniel/.claude/hooks/herdr-agent-state.sh` | `~/.claude/hooks/` | `herdr` terminal-integration hook. Referenced by `settings.json`, so it and the settings must be restored **together** or the hook fails |
| `Users/daniel/.claude/skills/find-skills` | `~/.claude/skills/` | **A relative symlink**, not a directory → `~/.agents/skills/find-skills`. It looks broken while it sits in the archive and resolves correctly the moment it's moved back. Do not "fix" it |
| `Users/daniel/.claude/plugins/` | `~/.claude/plugins/` | Whole plugin subsystem, 454 files (gopls-lsp v1.0.0 + the `claude-plugins-official` marketplace clone) |
| `extracted/claude.json.mcpServers.json` | the `mcpServers` key in `~/.claude.json` | The two global MCP servers: `context7` and `playwright` |

## Verified current state (as of 2026-09-01)

- Archive is **intact and un-drained** — all five items present, 454 plugin files, symlink preserved.
- Live `~/.claude/` has **no** `CLAUDE.md`, `hooks/`, `plugins/`, or `skills/` — the reset is still in effect.
- `mcpServers` in `~/.claude.json` is `{}` — the deferred reset step was completed, so **it does need restoring**.
- Auth is intact (`oauthAccount` and `userID` both present).
- ⚠️ A **stub `~/.claude/settings.json`** now exists containing only
  `{"agentPushNotifEnabled": true}`. It was written by a later session and did
  not exist when the archive was made. The restore overwrites it, which is
  correct — it holds nothing the archive doesn't already have.

## The restore

Quit Claude Code entirely first, then from a plain shell:

```sh
set -e
B=~/agent-config-backup-2026-08-31

# items 1-5: move the files back
mv "$B/Users/daniel/.claude/settings.json" ~/.claude/settings.json
mv "$B/Users/daniel/.claude/CLAUDE.md"     ~/.claude/CLAUDE.md
mv "$B/Users/daniel/.claude/hooks"         ~/.claude/hooks
mv "$B/Users/daniel/.claude/skills"        ~/.claude/skills
mv "$B/Users/daniel/.claude/plugins"       ~/.claude/plugins

chmod 600 ~/.claude/settings.json
chmod +x  ~/.claude/hooks/herdr-agent-state.sh

# item 6: restore mcpServers, leaving every other key in the file alone.
# ONLY effective with no Claude Code running.
python3 -c "
import json,os
p=os.path.expanduser('~/.claude.json')
s=os.path.expanduser('~/agent-config-backup-2026-08-31/extracted/claude.json.mcpServers.json')
d=json.load(open(p)); d['mcpServers']=json.load(open(s))
json.dump(d,open(p,'w'),indent=2)
print('restored mcpServers:', list(d['mcpServers']))
"
```

Two things worth knowing about that script:

- These are `mv`, not `cp` — a successful restore **drains the archive**, leaving
  `Users/daniel/.claude/` empty. That's expected. Swap `mv` for `cp -a` if you
  want the archive to survive so you can re-run the reset later.
- `mv` onto an **existing directory** nests the source *inside* it rather than
  replacing it. The three directory destinations (`hooks`, `skills`, `plugins`)
  are all currently absent, so this is safe right now — but re-check with
  `ls ~/.claude` if you run it later.

## Verify

```sh
cat ~/.claude/settings.json                      # 8 keys: model opus, effort medium, hook, enabledPlugins, ...
ls -la ~/.claude/skills/find-skills              # must print as a symlink ->
readlink -f ~/.claude/skills/find-skills         # must resolve to an existing path
ls ~/.claude/skills/find-skills/                 # must contain SKILL.md
cat ~/.claude/plugins/installed_plugins.json     # gopls-lsp@claude-plugins-official 1.0.0
python3 -c "import json,os;print(list(json.load(open(os.path.expanduser('~/.claude.json')))['mcpServers']))"
```

Then start Claude Code and confirm `/mcp` lists `context7` and `playwright`,
`/plugin` shows `gopls-lsp` enabled, and the model shows Opus / medium effort /
fullscreen TUI.

## Going back to the clean slate

If you need the reset again after restoring, the archive's `RESTORE.md` §3
documents clearing `mcpServers`. With no session running:

```sh
python3 -c "import json,os;p=os.path.expanduser('~/.claude.json');d=json.load(open(p));d['mcpServers']={};json.dump(d,open(p,'w'),indent=2);print('mcpServers cleared')"
```

## If `~/.claude.json` gets damaged

There's no whole-file copy of it in the archive by design — a stale snapshot
would roll back usage counters, onboarding flags, and per-project trust
decisions. Claude Code keeps its own rotating snapshots (5 most recent) at
`~/.claude/backups/.claude.json.backup.<epoch-ms>`. Take the newest, copy it to
`~/.claude.json` with no session running, then re-apply the `mcpServers` step.

## Not in the archive, and not needed

The keychain OAuth entry, `~/.claude.json` itself, `~/.agents/skills/` (the
shared cross-agent skill bodies — only Claude's symlink into it was moved), all
session history and caches, and this repo's git-tracked `.claude/skills` symlink
were all deliberately left in place. See §5 of the archive's `RESTORE.md` for
the full list.
