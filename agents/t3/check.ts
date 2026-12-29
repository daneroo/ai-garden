// Check SSH access and T3 across the machines. Changes nothing.
// Run from galois: bun agents/t3/check.ts [-v]
// Prints what is wrong and how to fix it, and with -v the full tables. Exit code 1
// if a check fails.
//
// SSH: galois can log in to every machine in GROUP, and accepts no keys itself.
// Each machine in GROUP accepts the keys of galois and of all the others, no other
// key, and no password login. Compares keys; does not log in from one GROUP
// machine to another.
//
// T3: app and server are on the latest release, and the service started the server.
//
// Pairings: every app, and the phone, is paired with every server. A pairing lasts
// 30 days and renews when the app connects, so one that ends soon belongs to an app
// nobody has opened for weeks.
import { $ } from "bun";
import { homedir } from "node:os";
import { parseArgs } from "node:util";

export const LOCAL = "galois";
export const GROUP = ["abel", "gauss", "hardy", "omoxy", "shannon"];
const PUBLIC_KEY = ".ssh/id_ed25519.pub";
const AUTHORIZED_KEYS = ".ssh/authorized_keys";
// Never prompt, and never add to known_hosts.
const SSH = "ssh -o BatchMode=yes -o StrictHostKeyChecking=yes -o ConnectTimeout=5".split(" ");
const MARK = {
  ok: "\x1b[32m✓\x1b[0m", // green
  bad: "\x1b[31m✗\x1b[0m", // red
  closed: "no", // no access, as expected
  self: "-",
  unknown: "?", // could not be checked
};
export const PHONE = "pixel9";
const ENDS_SOON_DAYS = 10;
const T3_RELEASE = "https://api.github.com/repos/pingdotgg/t3code/releases/latest";
// Prints name=value lines. The server is whatever listens on T3's port, however it
// was started.
const T3_PROBE = `
echo "command=$(readlink ~/.local/bin/t3)"
echo "appPath=$(sed -n "s/^app='\\(.*\\)'/\\1/p" ~/.t3/bin/t3)"
echo "app=$(~/.t3/bin/t3 --version | grep -oE '[0-9]+[.][^ ]+')"
echo "server=$(curl -s -m 5 http://127.0.0.1:3773/.well-known/t3/environment |
  sed -n 's/.*"serverVersion":"\\([^"]*\\)".*/\\1/p')"
if [ "$(uname)" = Darwin ]; then
  pid=$(lsof -nP -iTCP:3773 -sTCP:LISTEN -t | head -1)
else
  pid=$(ss -ltnp 'sport = :3773' | grep -oE 'pid=[0-9]+' | head -1 | cut -d= -f2)
fi
if [ -n "$pid" ]; then
  echo "serverPath=$(ps -o command= -p $pid)"
  echo "startedBy=$(ps -o command= -p $(ps -o ppid= -p $pid))"
fi
echo "downloaded=$(ls ~/.t3/runtime/versions | tr '\\n' ' ')"
[ -d ~/.t3/ssh-launch ] && echo "sshLaunch=yes"
echo "sessions=$(~/.local/bin/t3 auth session list --json | tr -d '\\n')"
`;

type Host = Awaited<ReturnType<typeof readHost>>;
type Check = { label: string; offenders: string[]; unknown?: boolean; fix?: string[] };
type Machine = Awaited<ReturnType<typeof readT3>>;
type T3Facts = Partial<
  Record<
    | "command"
    | "appPath"
    | "app"
    | "server"
    | "serverPath"
    | "startedBy"
    | "downloaded"
    | "sshLaunch"
    | "sessions",
    string
  >
>;
type Session = { client: { label?: string }; expiresAt: string };
type Section = { title: string; table: string[][]; checks: Check[]; notes?: string[] };

async function main(): Promise<void> {
  const { values } = parseArgs({ options: { verbose: { type: "boolean", short: "v" } } });
  const machines = Promise.all([LOCAL, ...GROUP].map(readT3));
  const sections = await Promise.all([
    sshSection(),
    t3Section(await machines),
    pairingSection(await machines),
  ]);
  for (const section of sections) print(section, values.verbose);
  process.exitCode = sections.some(hasFailed) ? 1 : 0;
}

async function sshSection(): Promise<Section> {
  const local = await readLocal();
  const hosts = await Promise.all(GROUP.map(readHost));
  return {
    title: "SSH access",
    table: accessTable(local, hosts),
    checks: keyChecks(local, hosts),
  };
}

// One row per machine: can `from` get in to `to`?
function accessTable(local: Host, hosts: Host[]): string[][] {
  const all = [local, ...hosts];
  return [
    ["from \\ to", ...all.map((h) => h.name)],
    ...all.map((from) => [from.name, ...all.map((to) => access(from, to))]),
  ];
}

function access(from: Host, to: Host): string {
  if (from === to) return MARK.self;
  if (from.name === LOCAL) return to.readable && to.accepted.has(from.key) ? MARK.ok : MARK.bad;
  if (!from.readable || !to.readable) return MARK.unknown;
  if (to.name === LOCAL) return to.accepted.has(from.key) ? MARK.bad : MARK.closed;
  return to.accepted.has(from.key) ? MARK.ok : MARK.bad;
}

function keyChecks(local: Host, hosts: Host[]): Check[] {
  const knownKeys = new Set([local, ...hosts].map((h) => h.key));
  const unreadable = hosts.filter((h) => !h.readable).map((h) => h.name);
  const refused = hosts.flatMap((from) =>
    hosts.filter((to) => access(from, to) === MARK.bad).map((to) => [from.name, to.name]),
  );
  const unexpected = hosts.map((h) => ({ name: h.name, keys: unexpectedKeys(h, knownKeys) }));
  const cannotTell = unreadable.length ? ` (cannot tell without ${unreadable.join(", ")})` : "";
  return [
    { label: `${LOCAL} can log in to every machine`, offenders: unreadable, fix: unreadable.map((h) => `ssh ${h}   # is it on?`) },
    { label: `${LOCAL} accepts no keys`, offenders: [...local.accepted.values()], fix: ["vi ~/.ssh/authorized_keys"] },
    {
      label: `The others accept each other's keys${notChecked(unreadable)}`,
      offenders: refused.map(([from, to]) => `${from} cannot log in to ${to}`),
      fix: refused.map(([from, to]) => `ssh ${from} cat ${PUBLIC_KEY} | ssh ${to} 'cat >> ${AUTHORIZED_KEYS}'`),
    },
    {
      label: `No unexpected keys on the others${cannotTell}`,
      unknown: cannotTell !== "",
      offenders: cannotTell ? [] : unexpected.flatMap((h) => h.keys),
      fix: unexpected.filter((h) => h.keys.length).map((h) => `ssh -t ${h.name} vi ${AUTHORIZED_KEYS}`),
    },
    {
      label: `No password login on the others${notChecked(unreadable)}`,
      offenders: hosts.filter((h) => h.password).map((h) => h.name),
    },
  ];
}

function notChecked(names: string[]): string {
  return names.length ? ` (not checked: ${names.join(", ")})` : "";
}

function unexpectedKeys(host: Host, knownKeys: Set<string>): string[] {
  const unexpected = [...host.accepted].filter(([key]) => !knownKeys.has(key));
  return unexpected.map(([, name]) => `${host.name}: ${name}`);
}

async function readLocal() {
  const own = await $`cat ${homedir()}/${PUBLIC_KEY}`.quiet().text();
  const accepted = await $`cat ${homedir()}/${AUTHORIZED_KEYS}`.nothrow().quiet().text();
  return {
    name: LOCAL,
    readable: true,
    key: firstKey(own),
    accepted: parseKeys(accepted),
    password: false, // not checked on this machine
  };
}

async function readHost(name: string) {
  const own = await $`${SSH} ${name} cat ${PUBLIC_KEY}`.nothrow().quiet();
  // ssh itself failed: do not wait for the same timeout twice more.
  if (own.exitCode === 255) {
    return { name, readable: false, key: "", accepted: new Map<string, string>(), password: false };
  }
  const accepted = await $`${SSH} ${name} cat ${AUTHORIZED_KEYS}`.nothrow().quiet();
  // Offer no login method: the refusal lists the ones the host would accept.
  const refusal = await $`${SSH} -o PreferredAuthentications=none ${name} true`.nothrow().quiet();
  return {
    name,
    readable: own.exitCode === 0 && accepted.exitCode === 0,
    key: firstKey(own.stdout.toString()),
    accepted: parseKeys(accepted.stdout.toString()),
    password: /password|keyboard-interactive/.test(refusal.stderr.toString()),
  };
}

function firstKey(text: string): string {
  return [...parseKeys(text).keys()][0] ?? "";
}

// Key (its base64 part) -> name
function parseKeys(text: string): Map<string, string> {
  const lines = text.split("\n").filter((line) => !line.trim().startsWith("#"));
  const matches = lines.map((line) => line.match(/(?:ssh|ecdsa|sk)-\S+\s+(AAAA\S+)\s*(.*)/));
  return new Map(matches.flatMap((m) => (m ? [[m[1], m[2] || "no name"]] : [])));
}

async function t3Section(machines: Machine[]): Promise<Section> {
  const latest = await latestT3();
  return {
    title: `T3 (latest release: ${latest ?? "could not look it up"})`,
    table: [
      ["machine", "app", "server", "started by", "downloaded", "ssh leftovers"],
      ...machines.map(t3Row),
    ],
    checks: t3Checks(machines, latest),
    notes: [
      ...whereIs("app", machines, (m) => m.appPath),
      ...whereIs("t3 command", machines, (m) => m.command && `~/.local/bin/t3 -> ${m.command}`),
      ...whereIs("server", machines, (m) =>
        startedBy(m) === "app" ? "inside the app (temporary mount)" : m.serverPath,
      ),
    ],
  };
}

function t3Checks(machines: Machine[], latest?: string): Check[] {
  const answered = machines.filter((m) => m.answered);
  const silent = notChecked(machines.filter((m) => !m.answered).map((m) => m.name));
  const oldApps = answered.filter((m) => latest && m.app !== latest);
  const oldServers = answered.filter((m) => latest && m.server && m.server !== latest);
  const noService = answered.filter((m) => startedBy(m) !== "service");
  return [
    {
      label: `Apps on the latest release${silent}`,
      unknown: !latest,
      offenders: oldApps.map((m) => `${m.name}: ${m.app || "none"} (use its update button)`),
    },
    {
      label: `Servers on the latest release${silent}`,
      unknown: !latest,
      offenders: oldServers.map((m) => `${m.name}: ${m.server} (updating cuts off running threads)`),
      fix: oldServers.map((m) => `${t3On(m.name)} update --channel stable --yes`),
    },
    {
      label: `Every server started by its service${silent}`,
      offenders: noService.map((m) => `${m.name}: ${startedBy(m) || "not running"} (close T3 there first)`),
      fix: noService.map((m) => `${t3On(m.name)} up --lan --no-connect`),
    },
  ];
}

function t3On(name: string): string {
  return name === LOCAL ? "t3" : `ssh -t ${name} .local/bin/t3`;
}

function t3Row(m: Machine): string[] {
  if (!m.answered) return [m.name, "no answer", "", "", "", ""];
  return [
    m.name,
    m.app || "none",
    m.server || "not running",
    startedBy(m),
    m.downloaded || "none",
    m.sshLaunch ?? "",
  ];
}

function startedBy({ serverPath, startedBy }: Machine): string {
  if (!serverPath) return "";
  if (startedBy?.includes("__service-launcher")) return "service";
  if (/T3-Code|T3 Code|mount_T3/.test(`${serverPath} ${startedBy}`)) return "app";
  return startedBy || "unknown";
}

// One line per distinct path, with the machines that have it.
function whereIs(what: string, machines: Machine[], pathOf: (m: Machine) => string | undefined) {
  const byPath = Map.groupBy(machines.filter(pathOf), pathOf);
  return [...byPath].map(([path, ms]) => `${what}: ${path} (${ms.map((m) => m.name).join(", ")})`);
}

async function latestT3(): Promise<string | undefined> {
  const release = await fetch(T3_RELEASE).then((r) => r.json()).catch(() => ({}));
  return release.tag_name?.replace(/^v/, "");
}

// Runs the script it gets on stdin.
export function shellOn(name: string): string[] {
  return name === LOCAL ? ["bash", "-s"] : [...SSH, name, "bash -s"];
}

async function readT3(name: string) {
  const out = await $`${shellOn(name)} < ${new Response(T3_PROBE)}`.nothrow().quiet().text();
  const lines = out.replaceAll(/\/(home|Users)\/daniel\//g, "~/").trim().split("\n");
  const facts = Object.fromEntries(lines.map((l) => l.split(/=(.*)/).map((part) => part.trim())));
  return { name, answered: out !== "", ...facts } as { name: string; answered: boolean } & T3Facts;
}

// One row per app: until when is it paired with each server?
function pairingSection(servers: Machine[]): Section {
  const apps = [...servers.map((m) => m.name), PHONE];
  const soon = isoDate(Date.now() + ENDS_SOON_DAYS * 86_400_000);
  const all = apps.flatMap((app) =>
    servers.map((s) => ({ app, server: s.name, until: pairing(app, s) })),
  );
  const missing = all.filter((p) => p.until === MARK.bad);
  const endsSoon = all.filter((p) => /^\d/.test(p.until) && p.until <= soon);
  const unread = notChecked(servers.filter((s) => !s.sessions).map((s) => s.name));
  return {
    title: "T3 pairings",
    table: [
      ["app \\ server", ...servers.map((s) => s.name)],
      ...apps.map((app) => [app, ...servers.map((s) => pairing(app, s))]),
    ],
    checks: [
      {
        label: `Every app paired with every server${unread}`,
        offenders: missing.map((p) => `${p.app} with ${p.server}`),
        fix: pairCommands(missing),
      },
      {
        label: `None ends within ${ENDS_SOON_DAYS} days${unread}`,
        offenders: endsSoon.map((p) => `${p.app} with ${p.server}: ${p.until}`),
        fix: pairCommands(endsSoon),
      },
    ],
  };
}

// One command per app, so that each screen is visited once.
function pairCommands(pairings: { app: string; server: string }[]): string[] {
  const byApp = Map.groupBy(pairings, (p) => p.app);
  return [...byApp].map(([app, ps]) => `bun agents/t3/pair.ts ${app} ${ps.map((p) => p.server).join(" ")}`);
}

// Valid until, or a mark.
function pairing(app: string, server: Machine): string {
  return server.sessions ? pairedUntil(app, server) || MARK.bad : MARK.unknown;
}

// The app's most recent pairing: older duplicates just run out. Empty if none.
function pairedUntil(app: string, server: Machine): string {
  const sessions: Session[] = JSON.parse(server.sessions || "[]");
  const ends = sessions
    .filter(({ client }) => client.label === app || client.label === `${app}-app`)
    .map(({ expiresAt }) => Date.parse(expiresAt))
    .filter((end) => end > Date.now());
  return ends.length ? isoDate(Math.max(...ends)) : "";
}

function isoDate(time: number): string {
  return new Date(time).toISOString().slice(0, 10);
}

function hasFailed({ checks }: Section): boolean {
  return checks.some((c) => c.offenders.length > 0);
}

function print({ title, table, checks, notes = [] }: Section, verbose = false) {
  console.log(`# ${title}\n`);
  if (verbose) printTable(table);
  for (const { label, offenders, unknown, fix = [] } of checks) {
    console.log(`- ${unknown ? MARK.unknown : offenders.length ? MARK.bad : MARK.ok} ${label}`);
    for (const offender of offenders) console.log(`  - ${offender}`);
    if (offenders.length && fix.length) console.log(`\n      ${fix.join("\n      ")}\n`);
  }
  if (verbose) for (const note of notes) console.log(`- ${note}`);
  console.log();
}

function printTable([header, ...rows]: string[][]) {
  const widths = header.map((_, i) => Math.max(...[header, ...rows].map((r) => Bun.stringWidth(r[i]))));
  const line = widths.map((w) => "-".repeat(w));
  for (const row of [header, line, ...rows]) console.log(tableRow(row, widths));
  console.log();
}

function tableRow(cells: string[], widths: number[]): string {
  return `| ${cells.map((c, i) => pad(c, widths[i])).join(" | ")} |`;
}

function pad(cell: string, width: number): string {
  return cell + " ".repeat(Math.max(0, width - Bun.stringWidth(cell)));
}

if (import.meta.main) {
  await main();
}
