// Pair one machine's app, or the phone, with servers, one after the other.
// Run from galois: bun agents/t3/pair.ts <app> <server>...
//
// For each server: creates a code there, opens it in the app, and waits until the
// server shows the new pairing. Someone must confirm on the app's screen. Pairing
// again is also how to renew one that ends soon: the old one just runs out.
import { $ } from "bun";
import { GROUP, LOCAL, PHONE, shellOn } from "./check.ts";

const QR_HOST = "gauss"; // galois has no qrencode
// Prints the pairing URL, then ends when the server has a new session with that
// label. One connection for both: Omarchy limits how often one can connect.
const PAIR_ON_SERVER = `
t3=~/.local/bin/t3
sessions() {
  $t3 auth session list --json |
    jq -r --arg label "$label" '.[] | select(.client.label == $label) | .sessionId' | sort
}
PATH=$PATH:/Applications/Tailscale.app/Contents/MacOS
[ -n "$host" ] || host=$( (tailscale ip -4 || Tailscale ip -4) 2>/dev/null | head -1)
[ -n "$host" ] || exit 1
before=$(sessions)
code=$($t3 auth pairing create --label "$label" --ttl 15m --base-url "http://$host:3773" --json)
trap '$t3 auth pairing revoke "$(jq -r .id <<<"$code")" >/dev/null 2>&1' EXIT
trap 'exit 1' TERM INT HUP
jq -r .pairUrl <<<"$code"
# Until paired, too late, or pair.ts was stopped.
for _ in $(seq 440); do
  sleep 2
  [ -n "$(comm -13 <(echo "$before") <(sessions))" ] && exit 0
  ps -p $PPID >/dev/null || break
done
exit 1
`;
// The app needs the variables of the desktop session, which ssh does not have.
const OPEN_ON_LINUX = `
set -a
eval "$(systemctl --user show-environment |
  grep -E '^(XDG_RUNTIME_DIR|DBUS_SESSION_BUS_ADDRESS|DISPLAY|WAYLAND_DISPLAY|HYPRLAND_INSTANCE_SIGNATURE)=')"
setsid xdg-open "$link" >/dev/null 2>&1 </dev/null &
`;

async function main(): Promise<void> {
  const [app, ...servers] = process.argv.slice(2);
  const machines = [LOCAL, ...GROUP];
  if (![...machines, PHONE].includes(app) || !servers.length || !servers.every((s) => machines.includes(s))) {
    console.error(`Usage: bun agents/t3/pair.ts <app> <server>...
  app: ${[...machines, PHONE].join(", ")}
  server: ${machines.join(", ")}`);
    process.exit(2);
  }
  console.log(`Go to ${app}. ${servers.length} to confirm there, one at a time.\n`);
  for (const server of servers) {
    if (await pair(app, server)) continue;
    console.log(`Stopped at ${server}. Run it again for the rest.`);
    process.exit(1);
  }
}

async function pair(app: string, server: string): Promise<boolean> {
  const variables = `label=${app}-app\nhost=${app === server ? "127.0.0.1" : ""}\n`;
  const onServer = Bun.spawn(shellOn(server), {
    stdin: new Response(variables + PAIR_ON_SERVER),
    stdout: "pipe",
    stderr: "inherit",
  });
  // Stopped here: hang up, and the server cancels the code.
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
    process.once(signal, () => {
      onServer.kill();
      process.exit(1);
    });
  }
  const url = await firstLine(onServer.stdout);
  if (!url.startsWith("http")) {
    console.log(`✗ ${server}: could not create a code`);
    return false;
  }
  console.log(`  ${server}: confirm on ${app}`);
  await (app === PHONE ? showQr(url) : openInApp(app, url));
  const paired = (await onServer.exited) === 0;
  console.log(paired ? `✓ ${server}: paired` : `✗ ${server}: not confirmed within 15 minutes`);
  return paired;
}

async function firstLine(stream: ReadableStream<Uint8Array>): Promise<string> {
  let text = "";
  for await (const chunk of stream) {
    text += new TextDecoder().decode(chunk);
    if (text.includes("\n")) break;
  }
  return text.split("\n")[0];
}

async function openInApp(app: string, url: string): Promise<void> {
  const link = `t3code://pair?pairingUrl=${encodeURIComponent(url)}`;
  const script = app === LOCAL ? `open '${link}'` : `link='${link}'\n${OPEN_ON_LINUX}`;
  await $`${shellOn(app)} < ${new Response(script)}`.quiet();
}

async function showQr(url: string): Promise<void> {
  const script = `qrencode -t ANSIUTF8 '${url}'`;
  console.log(await $`${shellOn(QR_HOST)} < ${new Response(script)}`.quiet().text());
  console.log("  On the phone: Environments > add > Remote Link, scan this");
}

if (import.meta.main) {
  await main();
}
