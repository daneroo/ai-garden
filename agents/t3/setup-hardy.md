# hardy: T3 backend + frontend (setup log)

Record of every step, as run, so it can be distilled into the Setup section of
[README.md](README.md). omoxy and shannon were set up on 2026-11-15 without
notes; this is the first recorded setup.

Target: hardy runs an always-on T3 server (backend) reachable from galois over
Tailscale, and its desktop app is a frontend. No T3 Connect on hardy.

## Starting state (2026-12-14, probed from galois over SSH)

- hardy: Omarchy x86_64, tailnet IP 100.75.114.108, `tailscale` at
  `/usr/bin/tailscale`
- `ssh hardy which t3` -> `/home/daniel/.local/bin/t3`; `ssh hardy t3 --version`
  -> `t3 v0.1.13` (run by Daniel)
- `readlink ~/.local/bin/t3` -> `/home/daniel/.t3/bin/t3`; `file ~/.t3/bin/t3`
  -> POSIX shell script, 2026-12-02 04:43
- `~/.t3/bin/t3` header: "Written by T3 Code: runs the desktop app's bundled t3
  CLI". It mounts `~/.local/share/t3code/T3-Code.AppImage` and runs the server
  bundled inside it. So the CLI version is the AppImage version: the CLI is
  updated by updating the app, not separately.
- AppImage `~/.local/share/t3code/T3-Code.AppImage` dated 2026-12-02; app not
  running; no `~/.t3/runtime` (no `t3 update` ever run)
- Two desktop entries for the same AppImage: `t3code.desktop` ("T3 Code") and
  `com.t3tools.T3Code.desktop` ("T3 Code (Beta)")
- `t3 status`: Service not installed, T3 Connect off, Local network off
- No Tailscale Serve config
- ai-garden cloned by Daniel at `/home/daniel/Code/iMetrical/ai-garden`
  (`e01182c8`, remote `git@github.com:daneroo/ai-garden.git`)
- galois: app and service 0.1.16

## Omarchy versions (2026-12-14, `pacman -Q` and `/var/log/pacman.log`)

All on `https://pkgs.omarchy.org/stable/$arch`. Earlier notes predate these
upgrades: re-verify, take nothing for granted.

| Host    | omarchy | hyprland    | Upgrade history                                     |
| ------- | ------- | ----------- | --------------------------------------------------- |
| gauss   | 4.6.0-1 | 0.57.2-12   | 4.5.0-3 -> 4.6.0-1 2026-12-05                       |
| hardy   | 4.6.0-1 | 0.57.2-12   | 4.5.0-3 -> 4.6.0-1 2026-12-06                       |
| omoxy   | 4.6.1-1 | 0.57.2-12.1 | 4.5.0-3 -> 4.6.1-1 2026-12-14 08:27 (skipped 4.6.0) |
| shannon | 4.6.1-1 | 0.57.2-12.1 | 4.6.0-1 2026-12-05, -> 4.6.1-1 2026-12-14 08:30     |

The two T3 install scripts are byte-identical on all four (sha256
`f7a96be33ed8...`, `122056e19328...`), so 4.6.0 vs 4.6.1 does not change how T3
is installed.

## How Omarchy installs and updates T3 (omarchy 4.6.0-1 on hardy)

- Menu: Install > AI > T3 Code runs
  `/usr/bin/omarchy-install-ai-t3-code
  [stable|nightly]`, which calls
  `/usr/bin/omarchy-install-t3code-app` (both in `pacman -Ql omarchy`)
- `omarchy-install-t3code-app`: downloads the AppImage named in the GitHub
  release feed (`latest-linux.yml`), checks sha512, installs it as
  `~/.local/share/t3code/T3-Code.AppImage`, writes `t3code.desktop`, links
  `~/.local/bin/t3` -> `~/.t3/bin/t3` (the app writes that launcher on first
  launch)
- `omarchy-install-ai-t3-code` also sets the Omarchy theme and drops the old
  pacman packages `t3code-bin` / `t3code-nightly-bin`
- Script's last line: "It updates itself; switch between Stable and Nightly in
  its settings." The unversioned AppImage name is what keeps the app's updater
  replacing the file in place.
- The system update does not update T3: no `omarchy-*update*` script mentions
  t3code (grep, 2026-12-14)

## Why a hardy-native agent (Omarchy skills)

Rule: Omarchy-specific work is done by an agent running on the Omarchy box (a T3
thread on that backend), not by an agent on galois over SSH. galois's agents do
not have Omarchy's skills.

Evidence (hardy, 2026-12-14):

- `omarchy-agent-skills-link` (in `pacman -Ql omarchy`): "Link Omarchy's agent
  skills into every agent harness". Targets `~/.agents/skills`,
  `~/.claude/skills`, `~/.codex/skills`, `~/.pi/agent/skills`,
  `~/.gemini/config/skills`, `~/.hermes/skills`. Links point into
  `/usr/share/omarchy/default/agents/skills/`; user links elsewhere are kept.
- Linked on hardy 2026-12-06 19:51, minutes after the 4.6.0-1 upgrade (19:47),
  into `~/.agents/skills`, `~/.claude/skills`, `~/.codex/skills`
- Skills: `omarchy` (REQUIRED for any `~/.config/` edit: hypr, omarchy,
  terminals, keybindings, monitors), `omarchy-diagnose-crash`
  (systemd-coredump), `omarchy-contribute`, `omarchy-make-app`, `-make-game`,
  `-make-plugin`, `-make-theme`. Also `superwhisper` (user-installed,
  `/opt/superwhisper`).

## Commands that matter (from `--help`, t3 0.1.16 on galois)

- `t3 update [--channel stable]` - switch this machine to a newer t3, including
  the service if installed
- `t3 up` - install the background service and choose remote access: `--lan`
  (LAN and tailnet, plain port, pairing code is the only lock), `--connect` /
  `--no-connect`. `--yes` gives a new machine T3 Connect: do not use it here.
- `t3 pair --tailscale [--label NAME] [--ttl 5m]` - publish the server over
  Tailscale Serve HTTPS and print a pairing URL/code. Likely how omoxy and
  shannon got their Serve route (`/` -> `127.0.0.1:3773`); not proven.
- `t3 environment` - name this environment
- `t3 status [--json]` - service and access settings

## Steps

Run from galois as `ssh hardy <command>` unless noted.

1. (pending) Update the app on hardy to 0.1.16: open T3 Code on hardy and accept
   its update. Not `t3 update` (that downloads a separate runtime into
   `~/.t3/runtime`, alongside the app's bundled CLI). Verify:
   `ssh hardy t3 --version`.

## Open questions

- Tailnet access mode: `--lan` (plain port over the tailnet), Tailscale Serve
  HTTPS (`t3 pair --tailscale`), or both as on omoxy and shannon
- Does the service get its own copy of T3? On omoxy the unit runs
  `~/.t3/runtime/versions/0.1.9/t3 __service-launcher`, not the AppImage. If so,
  app and service are updated separately (app: its own updater; service: "Update
  N servers" from a frontend). Check after `t3 up`.
- Does `t3 up` enable systemd linger (needed for the service to run without a
  login)?
