# T3 Code

One T3 setup across galois, abel, gauss, hardy, omoxy and shannon, plus the
phone. Each machine runs the T3 service; each app connects to all of them.

- Site and docs: <https://t3.codes/docs>
- Source and releases: <https://github.com/pingdotgg/t3code>
- Computer use (desktop control) per host:
  [`computer-use.md`](./computer-use.md)

## TODO

- [ ] Agree what each machine should look like (abel, set up by hand on 2026-12-28,
      is the happy path), and have `check.ts` check it
      and print the commands that fix it. Open: do laptops (hardy, abel) run the
      service?
- [ ] `check.ts`: pairings (which app is paired with which server, expiry), and
      commands to pair what is missing
- [ ] `check.ts`: links. First decide who links to whom, and with what access
- [ ] `check.ts`: short output by default, everything with `-v`
- [ ] Reboot test: each service comes back with nobody logged in
- [ ] Decide: close the service to the home network, Tailscale only? Today both
      can reach it, and a pairing code is the only lock
- [ ] Shared agent instructions, skills and MCP servers on every machine
- [ ] Browser on the Linux machines (`sudo t3 browser setup`), with a dedicated
      agent profile and accounts
- [ ] Maybe: shared server defaults through `policy.json`
- [ ] Stretch: move this to `omarchy-garden`, next to its other reconcile loops
      (same idea as `reconfig` in `~/.dotfiles` for macOS): declare the state,
      show the difference, apply it

## Usage

### Check everything

From galois:

```sh
bun agents/t3/check.ts               # or: | gum format
```

It changes nothing.

- SSH access: who can log in to whom, checked against the rules at the top of the
  script. galois goes out only; nobody's key gets in. Exit code 1 if a rule fails
- T3: a report, not a check. App and server versions, where they are, and what
  started the server

### Update

- All at once: in an app, "Update this app and N providers" and "Update N
  servers". Then run `check.ts`
- One machine: the app with its own button, the service with
  `t3 update --channel stable --yes`
- Restart only: `t3 service restart` on the machine
- Roll back: `t3 update <version> --allow-downgrade`
- A restart cuts off any turn that is running. Update when threads are idle

### Pair an app with a server

- On the server: `t3 pair --label <client>-app --ttl 15m`
- In the app: Environments > add > Remote Link, and paste the pairing URL
- Change the host in that URL: `127.0.0.1` for the app's own machine, the
  server's Tailscale IP for any other
- Never paste a pairing URL into a chat. If you did:
  `t3 auth pairing list`, then `t3 auth pairing revoke <id>`

## Setup

Add a machine:

1. Exchange SSH keys with the others, and add it to `GROUP` in `check.ts`
2. Install or update the app (Omarchy: Install > AI > T3 Code)
3. With the app closed, install the service: `t3 up --lan --no-connect`
4. Open the app and choose "Turn off and open"
5. Pair its app with every server, and every app with its server
6. Run `check.ts`

## Context

### Goal

One AI dev environment: several screens, several machines, several agents.

- Start a task on one machine, follow it from the phone, resume it anywhere
- A new thread on any agent (Claude, Codex) gets the same instructions, tools
  and browser
- Adding or replacing a machine takes one pass through [Setup](#setup)

### Decisions

- Tailscale only, no T3 Connect. Its free tier covers 3 machines and we have 6,
  and it lets machines be reached from the internet. Its one advantage, no
  pairing per device, matters less now that pairings renew by themselves
- Every machine is both a server and a client
- Agent logins stay per machine. Do not copy OAuth files: refresh tokens rotate
- Browser logins stay per machine too. Do not sync browser profiles

### How it fits together

- App and service are two separate copies of T3 with separate updates. The app's
  button updates the app and the `t3` command; `t3 update` updates the service
- Omarchy (or brew on galois) installs only the app. The service comes from
  `t3 up`
- A server can be started by the service, by the app, or by another machine's app
  over SSH. We want the service
- Connect with Remote Link, not SSH. Over SSH, the app uses a server that is
  already running; if there is none, it starts its own, downloading T3 into
  `~/.t3/runtime/versions` if needed
- Do not use `t3.codes/install.sh` here: it replaces the `~/.local/bin/t3` link
  that Omarchy made
- Only one server can run per machine. With "Local environment" on, the app
  starts its own and the service cannot start. Hence: off everywhere
- The service starts at boot without a login (systemd linger, set by `t3 up`);
  on galois, at login
- `t3 up --yes` turns on T3 Connect on a new machine. Use
  `--lan --no-connect`
- Omarchy's system update does not touch T3

### Who changes what

Seen on our machines, by comparing files before and after:

| Action                           | App      | `t3` command       | Service's copy  | Seen on                  |
| -------------------------------- | -------- | ------------------ | --------------- | ------------------------ |
| Omarchy's installer              | replaced | follows the app    | -               | abel 2026-12-28          |
| App's own update button          | replaced | script rewritten   | -               | hardy, gauss 2026-12-14  |
| Opening the app after an update  | -        | script rewritten   | -               | abel 2026-12-28          |
| `t3 up`                          | -        | -                  | downloaded      | gauss, abel 2026-12-28   |
| `t3 update`                      | -        | -                  | downloaded      | hardy 2026-12-14         |
| "Update servers" from another app | -       | -                  | downloaded      | omoxy, shannon (likely)  |

- Omarchy's installer also works over SSH, with T3 closed:
  `omarchy-install-ai-t3-code stable --no-launch`. It needs the desktop
  session's variables (`systemctl --user show-environment`), and no password if
  `fuse3` is installed
- `~/.local/bin/t3` -> `~/.t3/bin/t3` (script written by T3) -> the app. So the
  `t3` command always has the app's version, not the service's
- Opening the app starts its own server when Local environment is on, which is
  the default. That server listens on `127.0.0.1` only
- With the service already running, the app asks instead: "Turn off and open"
  turns Local environment off
- `t3 up` adds a systemd user unit, `~/.t3/service.env` and its own T3 in
  `~/.t3/runtime/versions`, turns linger on, and needs no password

### Pairings

- Pairing lets one machine's app use another machine's server. Per app and per
  server. They last 30 days and renew while in use
- Can be done from galois without copying codes: create the code on the server
  (`t3 auth pairing create --json`), open its `t3code://pair` link on the app's
  machine. Someone must then confirm on that screen
- Phone: `t3 pair` prints the home network address. For a link and QR code with
  the Tailscale one, run on the server:
  `t3 auth pairing create --label pixel9 --ttl 15m --base-url "http://$(tailscale ip -4):3773" --json | jq -r .pairUrl | tee /dev/tty | qrencode -t ANSIUTF8`,
  then add it on the phone with Remote Link
- So go screen by screen: all of one machine's dialogs in a row, the next only
  after the last is confirmed, with codes that live 15 minutes
- `connected` in `t3 auth session list` always says false from the command line.
  Use the last connected time
- Pairings made by 0.1.9 apps never renew, even after an update: pair again
- "Sign-in refused" on a route: add the same route again with a fresh code
- Revoking a session cuts that app off from that server on all routes
- Tailscale IPs, not names: MagicDNS is off on the phone

### Links

- A link lets an agent on one server start and follow threads on another. Apps
  do not need links
- Links refuse plain `http`, so they need Tailscale Serve

### Where settings live

- Server, per machine: `~/.t3/userdata/settings.json`. Defaults can come from
  `/etc/t3code/policy.json` (Linux) or
  `/Library/Application Support/T3Code/policy.json` (macOS). An invalid policy
  file keeps T3 from starting
- App, per device: `client-settings.json` and `keybindings.json`. Its list of
  servers is encrypted, and nothing syncs it
- Instructions and skills belong to each agent (`~/.claude`, `~/.codex`,
  `~/.pi`); T3 does not share them. T3 did not support Pi for MCP or browser
  tools as of 2026-12-14

### Gotchas

- On a machine that is always on, app and service download updates in advance. A
  newer version in `~/.t3/runtime/versions` is not necessarily the one running
- After "Update all" from an app, a service was once left starting from its old
  version (2026-12-14). Running `t3 update` with the service's own copy fixed it
- On Omarchy, `codex --version` and the like go through mise, which installs the
  latest first. Use `mise ls <tool>`

### Telling machines apart in the sidebar

- Default grouping merges checkouts of one repo across machines, which hides the
  machine. "Keep separate" or "Group by repository path" shows it
- Name and icon are set per machine: `t3 environment name "..."`, and Settings
- Thread cards can show the environment: <https://t3.codes/docs/thread-sidebar>
