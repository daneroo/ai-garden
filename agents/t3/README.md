# T3 Code

One app and one server on each machine. Any screen, phone included, can follow
any thread.

## Status (2026-12-29)

- All six machines on 0.1.18
- All apps and the phone paired with all servers
- All SSH checks pass
- Removing and restoring a pairing works (galois's app with abel)

## TODO

- [ ] Should the laptops (abel, hardy) keep a server?
- [ ] Reboot test: server is back with nobody logged in
- [ ] Close port 3773 to the home network?
- [ ] `check.ts`: run the fixes, not only print them
- [ ] Links between servers: which ones?
- [ ] Same instructions, skills and MCP servers everywhere
- [ ] Browser for agents on Linux
- [ ] Keep this here, or move it to `omarchy-garden`?

## Usage

From galois:

```sh
bun agents/t3/check.ts               # what is wrong, and the command to fix it
bun agents/t3/check.ts -v            # full tables
bun agents/t3/pair.ts abel gauss     # pair abel's app with gauss, or renew
bun agents/t3/pair.ts pixel9 gauss   # the phone: shows a QR code
```

- `check.ts` changes nothing. `pair.ts` waits for your click on the app's screen
- Update: in an app, "Update this app and N providers", then "Update N servers".
  Wait until no thread is running ([more](#updates))
- Without the script: [pairing](#pairing), [phone](#phone)

## Setup

1. Join Tailscale, exchange SSH keys, add it to `GROUP` in `check.ts`
2. Install the app: Omarchy > Install > AI > T3 Code (galois: brew `t3-code`)
3. Close the app, run `t3 up --lan --no-connect` (never `--yes`)
4. Open the app, click "Turn off and open"
5. Run `check.ts`, then the pairing commands it prints
6. Add a project

## Details

Reference. Look things up here, no need to read it through.

### SSH rules

- galois goes out only. No `authorized_keys`. Password SSH into galois is
  intended and stays.
- abel, gauss, hardy, omoxy and shannon accept galois's key and each other's,
  nothing else, and no password login.
- The script logs in from galois and compares keys for the other directions.
- `check.ts` checks these, T3 versions, and pairings: missing, or ending within
  10 days. Exit code 1 if anything fails.

### Updates

- Use the app's update button. Omarchy system updates skip T3.
- Over SSH on Omarchy, close the app, load the desktop session variables from
  `systemctl --user show-environment`, then run
  `omarchy-install-ai-t3-code stable --no-launch`.
- Update one service with `t3 update --channel stable --yes`.
- Restart the same version with `t3 service restart`.
- Roll back the service with `t3 update <version> --allow-downgrade`.
- Run `check.ts` again. Downloads can be ahead of the running server.
  If the service still lags, use `t3 service install` to match the app.
  Check `~/.t3/userdata/logs/boot-service.log` if it fails.

### Pairing

1. On the server: `t3 pair --label <client>-app --ttl 15m`. One code per app.
2. In the URL, replace the LAN address with the server's Tailscale IP, or with
   `127.0.0.1` for its own app.
3. In the app: Environments > add > Remote Link, and paste the URL.
4. On the server, `t3 auth session list` shows the new label. Go by the last
   connected time: `connected` always says false there.

- Several to pair: finish one screen before going to the next.
- `pair.ts` creates the code over SSH and opens it in the app as
  `t3code://pair?pairingUrl=<urlencoded>`. Someone must still click there.
- To renew: open T3 on that machine, or pair again.
- Keep pairing codes and URLs out of chat. If one leaks, run
  `t3 auth pairing list` then `t3 auth pairing revoke <id>` on the server.

### Phone

MagicDNS is off on the phone. Run this on the server and scan the QR code in
Remote Link. If `tailscale` is missing from PATH, substitute the server's
Tailscale IP for `$(tailscale ip -4)`.

```sh
t3 auth pairing create --label pixel9 --ttl 15m \
  --base-url "http://$(tailscale ip -4):3773" --json |
  jq -r .pairUrl | tee /dev/tty | qrencode -t ANSIUTF8
```

### How it fits together

- Aim for the same tools, instructions and browser in every new agent thread.
- The app and service are separate copies with separate updates. The `t3`
  command follows the app. Never use `t3.codes/install.sh`. It replaces
  Omarchy's `~/.local/bin/t3` link.
- Only one server can own `~/.t3/userdata`. Local environment starts one that
  blocks the service. Use Remote Link, never SSH in the app. SSH can launch its
  own server if the service is down.
- Omarchy uses systemd linger (enabled by `t3 up`) after disk unlock. hardy
  needs a passphrase. On galois, launchd starts the service at login.
- Use Tailscale between machines, not T3 Connect (`t3 up --yes` turns it on). It
  adds an internet route and its
  free tier covers three machines. Today `--lan` exposes port 3773 on both the
  LAN and Tailscale, with only a pairing code for access.
- Apps pair directly. Server links let agents start and follow threads elsewhere,
  and let a thread move to another machine. One-way, no chaining, 30 idle days.
  Plain `http` to a Tailscale IP is allowed, so Tailscale Serve is not needed
  (T3 docs, not tried here). Sharing a thread snapshot needs no link.
- Tailscale Serve is on for omoxy and shannon only.

### Gotchas

- Sessions renew in use and expire after 30 idle days. For "Sign-in refused",
  add the same route with a fresh code. Revoking a session can cut off every
  route from that app to that server.
- Each app keeps its own encrypted server list.
- The app groups projects with the same git remote across machines. Settings >
  Projects lists each group's folders ("checkouts"), with a grouping rule each.
  Left at the default. For later: a monorepo subfolder as its own project.
- To see each thread's machine in the sidebar: Settings > Labs > "Two-line folder
  rows". Per device.
- Sign in to agents and browsers per machine. OAuth refresh tokens rotate.
  Never copy credentials or sync browser profiles.
- Server settings live in `~/.t3/userdata/settings.json`. An invalid policy
  prevents startup.
- T3 imports only the last 30 days of Claude sessions.
- On Omarchy use `mise ls <tool>`. Asking a tool for its version can install it.
- Old duplicate sessions on gauss, hardy, omoxy and shannon expire by themselves
  on Jan 13 and 14, 2027.
- hardy logs in by itself after a reboot, so its quick return proves nothing
  about starting without a login.
- Linux browser: `sudo t3 browser setup`, with its own agent profile and
  accounts. Shared server defaults could go in `policy.json`.

### For agents

- Agree on changes with Daniel before writing code or touching a machine.
  Work from galois over SSH. Prefer Omarchy's installers and update paths.
- Pairing: tell Daniel which machine to go to. One dialog at a time, the next
  only after the server shows the last one.
- Report what you found first. Declare the target, show the difference, apply.
  For offline machines show `?` and suggest nothing, especially no key removal.
- Write `check.ts` top down in Bun/TypeScript. Group constants, use function
  declarations and skip emoji. Keep output clear with or without `gum format`.
- This repo is public. Keep private addresses, codes and credentials out.

[Docs](https://t3.codes/docs) · [Source](https://github.com/pingdotgg/t3code) ·
[Computer use](./computer-use.md)
