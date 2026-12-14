# T3 Code

- Site and docs: <https://t3.codes/docs>
- Source and releases: <https://github.com/pingdotgg/t3code>
- Computer use (desktop control) per host:
  [`computer-use.md`](./computer-use.md)
- hardy setup log (first recorded backend setup):
  [`setup-hardy.md`](./setup-hardy.md)
- Consolidation plan and inventory (draft):
  [`plans/T3-CONSOLIDATION.md`](../../plans/T3-CONSOLIDATION.md)

## TODO

- [ ] Stage B: bring every host to the same stable version, from one frontend
      (below)
- [ ] Record the post-update versions in the plan's inventory table

## Operations

### Check a host

```sh
t3 --version          # CLI version
t3 status             # service version, remote access mode
t3 service status     # launchd (macOS) / systemd user unit (Linux)
t3 environment list   # fails with ServerOwnsDatabaseError when CLI != service
```

### Update everything (from one frontend)

Preferred: one 0.1.16+ desktop app updates itself, every connected server, and
their providers ("Update this app and N providers", "Update N servers").

- App: checks for updates but never downloads or installs on its own
  (`setAutoDownload(false)`, `setAutoInstallOnAppQuit(false)`). Click update.
- Servers: each must advertise `serverSelfUpdate: "boot-service"` at
  `/.well-known/t3/environment`. galois, omoxy, and shannon did on 2026-12-14,
  including the 0.1.9 servers.
- Providers: updated through the package manager that owns each CLI (brew on
  galois).
- Omarchy's system update does not touch T3. T3 is a user AppImage at
  `~/.local/share/t3code/T3-Code.AppImage`, not a pacman package.

Verify, from any host:

```sh
curl -s https://<host>.tail62209.ts.net/.well-known/t3/environment   # serverVersion, capabilities
t3 status                                                            # on the host: Service installed · t3@X
```

The app warns "Version mismatch" only when a server is older than the app. An
app older than its servers gets no warning.

Session renewal: `accessTokenRenewal` is advertised by 0.1.16 (galois) and not
by 0.1.9. Sessions paired 2026-11-15 expire 2026-12-15 unless they renew.

Fallback, per host: `t3 update --channel stable`. Pin only for a rollback:
`t3 update <version> --allow-downgrade`.

Rules:

- Probe provider CLIs without running them through mise shims. On Omarchy,
  `codex --version` installs `latest` first. Use `mise ls <tool>` instead.
- Update while no thread on that host is mid-turn. The default is
  `continueThreadsAfterServerUpdate = true`, so threads resume, but a turn in
  flight is cut off.
- Brew lists the galois `t3-code` cask as `auto_updates`, so `brew upgrade`
  skips it without `--greedy`. Let the app update itself.

### Sidebar: telling machines apart

Source: the 0.1.16 app bundle and <https://t3.codes/docs/thread-sidebar>.
Neither documents a per-thread machine marker.

- Project grouping (client setting `sidebarProjectGroupingMode`):
  - `repository` (default, "Group by repository"): checkouts of the same repo on
    different machines merge into one sidebar project. This is what hides the
    machine.
  - `repository_path` ("Group by repository path")
  - `separate` ("Keep separate"): one sidebar project per machine checkout
  - Per-project override: `sidebarProjectGroupingOverrides` (`inherit`,
    `repository`, `repository_path`, `separate`)
- Machine identity (server settings, on each host):
  - `environmentName`: label shown everywhere (`t3 environment name "..."`)
  - `environmentIcon`: one of `server`, `cloud`, `linux`, `desktop`, `laptop`,
    `mac-mini`, `mac-studio`. Unset falls back to the detected kind. Detected
    2026-12-14: galois `mac-mini`, omoxy `cloud`, shannon `desktop`
- Not machine-related: "Environment identification"
  (`environmentIdentificationMode`) picks the release-channel artwork or the
  version pill. Project icons apply across checkouts, so they don't separate
  machines either.
- Thread cards (client setting `sidebarRowLayout`, 0.1.16+, absent in 0.1.9):
  "Choose what sidebar thread cards show, and where." Items: Thread title,
  Project icon, Project name, Environment (`wide` or `compact`), Branch and
  worktree, Running terminals, Pull request, Linked issues, Provider, Running
  subagents, Time and status, Spacer. Rows: top, middle, bottom, hidden.
  Default: top = project icon, project name, time; middle = title; bottom =
  environment (wide), terminals, subagents, PR, issues, provider.
- Sidebar search also matches the environment label.
- Labs, "Boring sidebar (group by project)": project folders instead of Pinned,
  Active, and Working sections.

### Versions log

| date       | galois app / service | omoxy app / service | shannon app / service | how                        |
| ---------- | -------------------- | ------------------- | --------------------- | -------------------------- |
| 2026-12-08 | 0.1.13 / 0.1.9       | 0.1.9 / 0.1.9       | ? / 0.1.9             | baseline                   |
| 2026-12-14 | 0.1.16 / 0.1.16      | 0.1.9 / 0.1.9       | 0.1.9 / 0.1.9         | galois: `t3 update 0.1.16` |

## Setup

Not yet written. The provisioning runbook is Stage I of the plan.

## Context

T3 Code is the biggest step up so far for coordinating concurrent work. The
previous step was herdr. Both make most concurrent efforts visible from one
place, but not all of them. The consolidation goal includes closing that gap:
every backend is reachable and visible from every frontend.
