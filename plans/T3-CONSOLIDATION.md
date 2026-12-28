# T3 Code Consolidation (DRAFT)

Doc clean-up (Daniel, 2026-12-14): the Omarchy-specific T3 setup (installer and
update path, app vs service copies, Omarchy agent skills, `xdg-open` pairing via
`agents/t3/t3-pair.py`) moves or is mirrored to `~/Code/Omarchy/omarchy-garden`
(e.g. `T3.md`); ai-garden keeps the cross-machine view and links there.
`agents/t3/setup-hardy.md` is the raw log to split.

Draft only: not a decided plan. Use cases, host roles and connectivity
(Tailscale, T3 Connect, or mixed) are still open as of 2026-12-14.

Why: the first step in leveraging up. Make AI use consistent here first, then
use it to manage the other repos and efforts. ai-garden is not the hub. T3 is
the biggest coordination step up so far (herdr was the previous one). It shows
most concurrent efforts; the goal is to show all of them.

One logical AI dev environment: multiple frontends, multiple execution hosts,
multiple harnesses, one configuration strategy. T3 Code is the orchestration
layer. Tailscale only, no T3 Connect, nothing public.

Status: Stage A (discovery) done 2026-12-08. Nothing changed on any host.

Scope: this repo holds docs only (inventory, decisions, runbooks, shared
instruction text). System-managed config lives elsewhere:

- `~/.dotfiles` (daneroo/dotfiles): galois/macOS; brew, mise, npm, Stow
- `~/Code/iMetrical/im-qcic` `infra/qcic-core/flake.nix`: the only persistent
  Nix config (NixOS on qcic-syno)
- `~/Code/iMetrical/nix-garden`: earlier NixOS builds of gauss and hardy. Both
  hosts now run Omarchy
- omarchy-garden: Omarchy host docs

Source brief: ChatGPT handoff "AI Tooling Reorganization — T3 Code
Consolidation" (pasted into the Claude thread that wrote this doc).

## Acceptance criteria (from the brief)

- Start a task on gauss from galois, continue from the phone, resume on gauss
- New tasks on different harnesses get browser access with no reconfiguration
- Authenticated sites via a dedicated agent browser identity
- Every backend reachable over Tailscale only
- Headless backends run without a graphical login session
- Add/replace a frontend with minimal config
- Add a backend through a repeatable provisioning process
- Shared config, not N independent installations

## Hosts (hardware, from Daniel 2026-12-14)

| host    | hardware                                        | OS                  | T3 checked                                           |
| ------- | ----------------------------------------------- | ------------------- | ---------------------------------------------------- |
| galois  | Mac mini                                        | macOS               | 2026-12-14                                           |
| gauss   | Beelink SER8                                    | Omarchy, bare metal | 2026-12-14                                           |
| shannon | iMac 21.5-inch, Late 2012                       | Omarchy, bare metal | 2026-12-14                                           |
| omoxy   | QEMU VM on Proxmox, AMD Radeon RX 580 passed in | Omarchy             | 2026-12-14                                           |
| hardy   | ASUS Chromebook Flip C436                       | Omarchy, bare metal | 2026-12-08 (SSH timeout 2026-12-14)                  |
| abel    | MacBook Air (2018?)                             | Omarchy, bare metal | never (SSH: host key verification failed 2026-12-14) |
| pixel-9 | Pixel 9 Pro XL                                  | Android             | frontend only                                        |

Six potential hosts exceed T3 Connect's free limit (3); Pro allows 10.

Roles (proposed 2026-12-14, Stage C):

- Frontends: pixel-9, galois, gauss, hardy. No limit on frontends.
- Backends: galois, gauss, omoxy. Exactly the T3 Connect free limit.
- Neither for now: shannon, abel.

## Inventory (observed 2026-12-08)

Stale: since this inventory, every Omarchy box moved to 4.6.x (gauss, hardy
4.6.0-1; omoxy, shannon 4.6.1-1 on 2026-12-14). Re-verify before relying on
anything below. Current per-host checks: `agents/t3/setup-hardy.md`.

Upstream latest: v0.1.15 (2026-12-08). Nightly 0.1.16.

| host    | OS               | t3 CLI | server                      | service                  | exposure                   | browser runtime     |
| ------- | ---------------- | ------ | --------------------------- | ------------------------ | -------------------------- | ------------------- |
| galois  | macOS (mac-mini) | 0.1.13 | 0.1.9 (up since 2026-11-15) | launchd, KeepAlive       | 0.0.0.0:3773, pairing only | headless Chrome 157 |
| omoxy   | Omarchy          | 0.1.9  | 0.1.9                       | systemd user, linger=yes | 0.0.0.0:3773, pairing only | none                |
| shannon | Omarchy          | 0.1.9  | 0.1.9                       | systemd user, linger=yes | 0.0.0.0:3773, pairing only | none                |
| hardy   | Omarchy          | 0.1.13 | 0.1.13 desktop-local        | none, linger=no          | 127.0.0.1 only             | none                |
| gauss   | Omarchy          | 0.1.11 | not running                 | none, linger=no          | -                          | none                |
| pixel-9 | Android          | -      | -                           | -                        | frontend only              | -                   |

Harnesses (CLI on PATH):

| host    | claude  | codex   | pi    | opencode | T3-enabled providers |
| ------- | ------- | ------- | ----- | -------- | -------------------- |
| galois  | 2.1.336 | 0.173.0 | -     | 1.19.6   | claudeAgent, codex   |
| gauss   | 2.1.337 | 0.174.0 | 1.8.0 | 2.4.5    | not checked          |
| omoxy   | 2.1.339 | 0.174.0 | 1.8.0 | 2.4.6    | not checked          |
| shannon | 2.1.337 | 0.174.0 | 1.8.0 | -        | not checked          |
| hardy   | 2.1.337 | 0.174.0 | 1.8.0 | -        | not checked          |

omoxy row is an artifact: the 2026-12-08 probe called the tools through mise
shims, and mise installed claude 2.1.339, codex 0.174.0, pi 1.8.0, and opencode
2.4.6 at that moment. The pre-probe state is unknown. A 2026-12-14 probe
installed codex 0.177.4 the same way. Source:
`/etc/mise/conf.d/omarchy-tools.toml` (`latest`).

Other tailnet Linux peers (no T3 on :3773): abel, d1-px1, darwin, dirac, dizzy,
gateway, synk, syno, qcic-syno, scast-hilbert.

## Findings

Version skew

- galois service runs 0.1.9; the desktop app and CLI are 0.1.13, and 0.1.13 is
  already downloaded to `~/.t3/runtime/versions/`. The launchd plist still
  points at 0.1.9.
- Skew breaks the CLI: `t3 environment list` (0.1.13) refuses with
  `ServerOwnsDatabaseError`, while the 0.1.9 binary works.
- Four hosts span three versions. No host is on the latest 0.1.15.

Exposure

- Every service binds `0.0.0.0:3773` with "pairing code only". `t3 status` says:
  "Anyone on your LAN or tailnet can reach the port." This is not
  Tailscale-only.
- No host uses `tailscale serve`. The phone and `app.t3.codes` need HTTPS to
  pair, and `--tailscale-serve` provides it.

Frontends

- Each client keeps its own environment registry:
  `userdata/connection-catalog.json` (encrypted, per device). Without T3
  Connect, the docs describe no way to sync it.
- The galois desktop app runs with `localEnvironmentEnabled: false`, so it uses
  the background service. That is the right pattern for every desktop.
- `~/.t3/ssh-launch/` exists on galois (2026-12-02), which suggests a
  desktop-managed SSH launch targeted galois from another client.
- Linked environments (beta, 0.1.12+) cover threads only: launch, message,
  delegate, and read threads on another host. The 0.1.12 notes say "connect to
  interact without pairing each machine first" and "link a machine through
  another environment". `linkedEnvironmentsEnabled` is false and there are no
  links.

Browser

- On web, mobile, and remote environments, tabs stream from the host's headless
  Chromium. Profile state lives on the host
  (`~/.t3/userdata/server-browser/profiles/default`). The profile list is a
  per-device client setting (`client-settings.json` `browserProfiles`).
- No cross-host export, import, or sharing of browser auth is documented. The
  only import is desktop-only cookie import from a local Chrome, Safari, or
  similar browser.
- The Linux backends have no browser runtime yet. They need
  `sudo t3 browser setup` (AppArmor profile, libraries, fonts).
- Browser tools are `preview_*`, exposed through the T3 MCP server (`t3-code`).
  Verified for Claude in this session. The docs say T3 MCP injection covers
  Claude, Codex, Grok, OpenCode, and ACP agents, and that "Muse Code and Pi
  aren't supported yet". So Pi likely gets no browser tools today (to verify).
- `enableAgentBrowserAccess` is true by default and can be set through managed
  policy.

Config surfaces (where each thing lives)

- T3 server settings: `~/.t3/userdata/settings.json`, per host. These can be
  defaulted or locked through managed policy (`/etc/t3code/policy.json` on
  Linux, `/Library/Application Support/T3Code/policy.json` or a profile on
  macOS). `t3 policy settings` lists the keys. Use `locked: false` for defaults.
  An invalid policy, or unknown keys from a newer version, keeps T3 from
  starting.
- T3 client settings: `client-settings.json` and `keybindings.json`, per device.
  Cosmetic.
- MCP: T3 `mcpServers` in settings.json are added on top of each harness's own
  config. Pi is not supported.
- Skills and instructions: harness-native. T3 has no shared mechanism.
  - galois: `~/.codex/AGENTS.md` only (no `~/.claude/CLAUDE.md`); skills in
    `~/.agents/skills` (context7-mcp, find-skills) and `~/.codex/skills`
    (supacode-cli).
  - Linux hosts: Omarchy-installed skill symlinks into `/usr/share/omarchy/...`
    in all three skill dirs. omoxy has an older set.
- Provider auth: each Linux host has its own `~/.claude/.credentials.json` and
  `~/.codex/auth.json`. galois uses the macOS keychain for Claude. Each host is
  already logged in independently.

Declarative config reach

- `~/.dotfiles` (Go `reconfig` + brew + GNU Stow) runs on galois only. It
  installs `t3-code`, `claude-code@latest`, `codex`, and `opencode` casks and
  formulae.
- No Omarchy host (gauss, omoxy, shannon, hardy) has nix, home-manager, stow, or
  `~/.dotfiles`. nix-garden describes their earlier NixOS builds.
  - Persistent Nix exists only in im-qcic (qcic-syno), which runs no T3.
- omarchy-garden is checked out twice on galois: `~/Code/Omarchy/omarchy-garden`
  (6ae1a2d) and `~/Code/iMetrical/omarchy-garden` (b5078a1). Both are the same
  remote and have diverged heads.

## Answers to the brief's open questions

- Frontend sync without T3 Connect: not supported. Workaround to test is a hub:
  each frontend pairs to one always-on hub, and the hub links to the other
  backends. That is 3 + 4 pairings instead of 3 x 5.
- Backend sync: T3 server defaults via a policy file, deployed per OS. Skills,
  instructions, and MCP for each harness via files that we deploy ourselves.
  Provider CLIs are versioned per host.
- Provider auth: keep logging in on each host. Do not copy OAuth files, because
  refresh tokens rotate and copies diverge.
- Browser identity: "one logical identity" means one set of agent accounts
  (dedicated Google, GitHub, and similar), not one profile directory. Log in
  once per browser host through a streamed tab ("Take control"). Keep
  authenticated browsing on as few hosts as possible. Do not sync live Chromium
  profiles.
- Harness compatibility: Claude yes (verified). Codex probably (to verify). Pi
  probably not (documented gap).

## Staged plan

Each stage ends with acceptance tests. Proceed stage by stage after review. Docs
first: a stage's deliverable here is a doc (decision, runbook, or text). Host
changes are applied by hand from the runbook. Anything persistent goes into
`~/.dotfiles` or im-qcic, not here.

A. Discovery (done)

- [x] Inventory, docs, release notes, config surfaces

B. Version hygiene

- [ ] Follow the runbook and checklist in
      [`agents/t3/README.md`](../agents/t3/README.md) (stable channel)
- Accept: `t3 status` shows CLI == service on every host; `t3 environment list`
  runs with the installed CLI

C. Roles and topology

- [ ] Decide each host's role: backend (service + linger), frontend-only, or
      retired. Today gauss and hardy have no service
- [ ] Desktops use the background service (`localEnvironmentEnabled: false`)
- Accept: every backend survives reboot with no graphical login
  (`systemctl --user status t3code` after reboot, before login)

D. Tailscale-only exposure

- [ ] Per backend: `--tailscale-serve` (HTTPS via MagicDNS) and LAN off
- Accept: pixel-9 pairs via `https://<host>.<tailnet>.ts.net`; a LAN-only device
  cannot reach :3773

E. Hub experiment (linked environments, beta)

- [ ] Enable `linkedEnvironmentsEnabled` on the hub and one backend; link them
- Accept: from the phone, paired only to the hub, start a thread on shannon,
  continue it on galois, then resume it on gauss
- If this fails: accept per-device pairing (3 x N) and document it as a runbook

F. Shared harness config (instructions, skills, MCP)

- [ ] Write the global agent instruction text here (includes the browser-first
      rule) and list the shared skills
- [ ] Target paths: `~/.claude/CLAUDE.md`, `~/.codex/AGENTS.md`, and
      `~/.pi/agent/AGENTS.md`, plus skill dirs. Deployment is a dotfiles concern
- Accept: the same instruction hash on every host; each harness reports the rule
  when asked

G. Browser

- [ ] `sudo t3 browser setup` on Linux backends
- [ ] Dedicated `Agent` browser profile; per-host login with agent accounts
- Accept: Claude and Codex threads on a headless Linux backend open an
  authenticated site with no setup prompt. Record the Pi result

H. Server defaults via managed policy

- [ ] Minimal `policy.json` (`locked: false` defaults only), documented here.
      Deployment is a dotfiles concern
- Accept: `t3 policy show` loads the policy on every host

I. Provisioning runbook

- [ ] Add-a-backend steps: install t3, `t3 up`, linger, tailscale serve, browser
      setup, harness logins, config deploy
- Accept: a fresh tailnet host joins in one pass following only the runbook

## Open decisions

- Host roles: proposed under Hosts; confirm. Which backend is the always-on hub
- Whether Pi is a required harness before T3 supports MCP for it
- Connectivity: Tailscale-only vs T3 Connect (below)

### Connectivity: Tailscale-only vs T3 Connect

The brief said "Tailscale only, no T3 Connect". This is now open again because
per-device pairing does not scale.

Problem (observed 2026-12-14):

- Pairing is per device, per server: about 4 frontends x 3 to 5 backends.
- Sessions last 30 days. All three galois sessions (issued 2026-11-15) expire
  2026-12-15. Renewal needs `accessTokenRenewal`, which 0.1.16 servers advertise
  and 0.1.9 servers do not.
- Each device keeps its own environment list, and nothing syncs it.

Option 1: Tailscale-only (current)

- Keeps the original constraint: nothing beyond the tailnet, no third party.
- Every frontend pairs with every backend and stays renewed.
- A possible way to reduce pairing is linked environments plus "link a machine
  through another environment" (0.1.12+, beta), with one hub. Untested.

Option 2: T3 Connect for registry and sign-in, Tailscale for traffic

- "Every environment on the account is added and connects by itself." No
  per-device pairing. Renames propagate.
- Direct routes win: T3 "connects over the fastest working route" across LAN,
  Tailscale, and Connect. On Android, order routes so LAN and Tailscale come
  before Connect.
- Machines added through Connect "still sign in through T3 Connect", so sign-in
  depends on T3's service even when traffic is direct.
- Connect path: device to T3 Connect, then a `cloudflared` tunnel the host opens
  outbound. The docs claim only transport encryption, not end-to-end. They don't
  say whether prompts and thread content cross that path when it is used.
- Free: up to 3 host machines; phones and browsers don't count. More hosts need
  a paid T3 Chat account (Pro 10, Premier 100). Connect's own price isn't
  documented. Daniel sees T3 Chat at $8/month (2026-12-14); which tier that buys
  is unverified (t3.chat returned HTTP 429). Limits are capped per tier, not
  unlimited.
- Controls: "Require approval for new devices" (10-minute code,
  `t3 auth connect-device approve`), revoke per device. Turn off in Settings →
  Sharing & access. Managed policy `limits.connect: false` disables it while
  keeping LAN and Tailscale.
- Not documented: self-hosting the relay, Android registry sync, a CLI command
  to turn Connect off.

Option 3: T3 Connect publish-only, Tailscale for everything else (to test)

- `t3 connect link --publish-only` (0.1.16 help): "Link to publish agent
  activity only, with no managed tunnel. Reach this environment out of band
  (e.g. Tailscale)." No Cloudflare tunnel, so no relay route into the host.
- Gives push notifications and Live Activities on mobile
  (`t3 connect
  publish`).
- Used by the Lynx Solutions three-machine setup (Nov 2026).
- Unknown, to test: whether publish-only hosts appear automatically on every
  signed-in device (registry sync), and whether they count toward the 3-host
  limit.

Tests that decide between the options:

1. Session renewal: once omoxy and shannon run 0.1.16, check whether galois's
   sessions (`t3 auth session list`) move past 2026-12-15. Community reports
   (Lynx, Nov 7; t3code-anywhere, Dec 11) say pairings and links last 30 days
   and don't renew. The 0.1.11 release notes say directly paired devices renew.
   If renewal works, Option 1 costs one pairing per device and route.
2. Publish-only on one backend: does it show up on a second device without
   pairing?

Facts that shape the choice:

- Current backends are galois, omoxy, and shannon: exactly the free tier's 3.
  gauss, hardy, and abel run no service yet. All six would need Pro (10).
- The Connect route reaches hosts from the internet through T3's relay. That is
  the boundary the brief excluded.

Sources: <https://t3.codes/docs/remote-access>,
<https://t3.codes/docs/t3-connect-troubleshooting>,
<https://t3.codes/docs/managed-policy>, <https://t3.codes/privacy-policy>,
<https://t3.codes/security-policy> (read 2026-12-14).

Community write-ups (read 2026-12-14; none states a T3 version):

- <https://github.com/VisarDomi/t3code-anywhere>: agent runbook for Linux,
  macOS, and phone over Tailscale. Patches the AppImage (100-year pairing
  sessions, crash recovery). Not adopted: custom patches against a fast-moving
  app.
- <https://www.lynxsolutions.eu/insights/t3-code-setup-fleet-hq>: three
  machines. Tailscale HTTPS plus publish-only Connect, links in both directions
  (`t3 environment link https://<host>.<tailnet>.ts.net/
  --pairing-code <code> --access approval-required`).
  Access levels: `read-only`, `approval-required`, `auto-accept-edits`, `auto`,
  `full-access`. Rule: "Tailscale HTTPS between apps, never an SSH environment"
  (SSH environments started a second, drifting server). Also shares one
  instruction file and skills across machines (relevant to Stage F). The page
  carries an HTML comment aimed at AI summarizers; ignore it.
- <https://brigadestack.com/blog/brigade-t3-code-three-machines>: three
  machines, cross-machine work through its own `t3-fleet` tool, not linked
  environments. Notes "fifteen installs and fifteen logins" (5 providers x 3
  machines).
- <https://ardalis.com/how-to-set-up-t3-code-and-tailscale-on-windows-and-phone/>:
  one Windows host and a phone. Pairing is one-way, so each direction needs its
  own.
- Open T3 issues on the Tailscale path (2026-12-14): #26840 (LAN linking, 33
  comments), #16238 (Serve fails silently), #26450 (linked env picks a rejected
  Tailscale IP), #46608, #24516, #17362 (route flapping, toggle off). On the
  Connect path: #38671 (Connect-learned routes need the relay for tokens),
  #52367 (routes break after unlinking Connect). Sidebar machine names:
  discussion #31607.
