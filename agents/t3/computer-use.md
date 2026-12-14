# Computer use (desktop control) for T3 agents

Desktop control means an agent sees and drives native apps on a host's screen.
It is separate from T3's browser tools (`preview_*`), which stay the default for
web work.

## TODO

- [ ] galois (macOS): not investigated
- [ ] omoxy pilot decision: Cua Driver (below), or wait for T3 or OpenAI support
- [ ] Decide how an always-on service gets access to a desktop session (see
      Constraints)

## Status by host

| host    | OS              | native T3 desktop control | candidate                              | installed |
| ------- | --------------- | ------------------------- | -------------------------------------- | --------- |
| galois  | macOS           | not investigated          | -                                      | -         |
| omoxy   | Omarchy 4.6.1-1 | none found                | Cua Driver + Cua Hyprland plugin (MCP) | no        |
| shannon | Omarchy         | not checked               | same as omoxy                          | no        |

## omoxy (Omarchy Linux)

Source: a Codex thread in T3 running on omoxy, 2026-12-14. Re-checked from
galois the same day. "Verified" means re-checked with the evidence shown.

Verified:

- Omarchy `4.6.1-1`, Hyprland `0.57.2-12.1` (`pacman -Q`).
- Codex CLI `0.177.4` (`mise ls codex`). Installed 08:24 that day by a probe
  that ran `codex --version` through a mise shim, not chosen deliberately.
- Omarchy stable (`pkgs.omarchy.org/stable`) serves `cua-driver-bin 0.47.5-1`
  and `cua-hyprland-plugin 0.47.8-24`. Neither is installed (`pacman -Si`,
  `pacman -Q`). The package README still says stable has `0.33.2-3`; the live
  repo has the promoted version.
- T3's service process has no desktop session environment: only
  `XDG_RUNTIME_DIR`, no `WAYLAND_DISPLAY`, no `HYPRLAND_INSTANCE_SIGNATURE`. The
  systemd user manager has them. Cause: `t3code.service` started at 08:33:15, 5
  s after boot, before graphical login.
- T3 discussion #32088, "Linux desktop control for agents: a T3-mediated
  computer-use toolkit with per-action approval" (Ideas, 2026-11-06), is a
  community proposal, not a T3 feature.
- Cua platform support: Hyprland/Omarchy is Experimental ("General Hyprland
  support still needs an accepted input and permission design, packaged install
  and upgrade proof..."). Native Wayland is opt-in
  (`CUA_DRIVER_RS_ENABLE_WAYLAND=1`). On standard Wayland, raw input to an
  occluded window generally fails; AT-SPI actions work in the background.
- OpenAI: "Some features, including Computer Use, aren't yet available in the
  Linux preview" (What's new, Aug 10-14, 2026, ChatGPT desktop app). The
  Computer Use page lists only macOS and Windows. Wording came from a truncated
  fetch; read the page before quoting.

Not verified:

- Codex reports `computer_use=true` in that thread.
- Installed Hyprland, the ten ABI runtime versions, and the Hyprland and
  libstdc++ hashes match the package profile.
- That T3 exposes no native desktop-control tool. T3's `device_*` tools and
  `enableAgentDeviceAccess` (off by default) appear aimed at phones and
  simulators.

Pilot outline (not started):

1. Install `cua-driver-bin` and `cua-hyprland-plugin` from Omarchy stable.
2. Register Cua Driver as a Codex MCP server, using the packaged loader and
   explicit input opt-in.
3. Make the MCP process see the Hyprland session (see Constraints).
4. Check driver status, then test in a disposable native Wayland app. Expect
   background input to be app-dependent.

## Constraints

- An always-on service (linger, starts at boot) and access to a graphical
  session pull against each other. Restarting the service after login works
  until the next reboot. A durable fix is a design decision, not yet made.
- Browser tools need no desktop session (headless Chromium on the host).

## Sources

- <https://github.com/omacom/omarchy-pkgs/blob/master/pkgbuilds/cua-hyprland-plugin/README.md>
- <https://cua.ai/docs/cua-driver/guides/connect-your-agent>
- <https://cua.ai/docs/cua-driver/concepts/platform-support>
- <https://github.com/pingdotgg/t3code/discussions/32088>
- <https://learn.chatgpt.com/docs/whats-new>
- <https://learn.chatgpt.com/codex/computer-use>
