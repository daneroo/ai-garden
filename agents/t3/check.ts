// Report on SSH access and T3 across the machines. Changes nothing.
// Run from galois: bun agents/t3/check.ts (exit code 1 if an SSH check fails)
//
// SSH, checked: galois can log in to every machine in GROUP, and accepts no keys
// itself. Each machine in GROUP accepts the keys of galois and of all the others,
// no other key, and no password login. Compares keys; does not log in from one
// GROUP machine to another.
//
// T3, reported only: which app and server each machine has, where they are, and
// what started the server.
import { $ } from "bun";
import { homedir } from "node:os";

const LOCAL = "galois";
const GROUP = ["abel", "gauss", "hardy", "omoxy", "shannon"];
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
`;

type Host = Awaited<ReturnType<typeof readHost>>;
type Check = { label: string; offenders: string[]; unknown?: boolean };
type Machine = Awaited<ReturnType<typeof readT3>>;
type T3Facts = Partial<
  Record<
    "command" | "appPath" | "app" | "server" | "serverPath" | "startedBy" | "downloaded" | "sshLaunch",
    string
  >
>;
type Section = { title: string; table: string[][]; checks?: Check[]; notes?: string[] };

async function main(): Promise<void> {
  const sections = await Promise.all([sshSection(), t3Section()]);
  sections.forEach(print);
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
  const notChecked = unreadable.length ? ` (not checked: ${unreadable.join(", ")})` : "";
  const cannotTell = unreadable.length ? ` (cannot tell without ${unreadable.join(", ")})` : "";
  return [
    { label: `${LOCAL} can log in to every machine`, offenders: unreadable },
    { label: `${LOCAL} accepts no keys`, offenders: [...local.accepted.values()] },
    {
      label: `No unexpected keys on the others${cannotTell}`,
      unknown: cannotTell !== "",
      offenders: cannotTell ? [] : hosts.flatMap((h) => unexpectedKeys(h, knownKeys)),
    },
    {
      label: `No password login on the others${notChecked}`,
      offenders: hosts.filter((h) => h.password).map((h) => h.name),
    },
  ];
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

async function t3Section(): Promise<Section> {
  const latest = await latestT3();
  const machines = await Promise.all([LOCAL, ...GROUP].map(readT3));
  return {
    title: `T3 (latest release: ${latest})`,
    table: [
      ["machine", "app", "server", "started by", "downloaded", "ssh leftovers"],
      ...machines.map(t3Row),
    ],
    notes: [
      ...whereIs("app", machines, (m) => m.appPath),
      ...whereIs("t3 command", machines, (m) => m.command && `~/.local/bin/t3 -> ${m.command}`),
      ...whereIs("server", machines, (m) =>
        startedBy(m) === "app" ? "inside the app (temporary mount)" : m.serverPath,
      ),
    ],
  };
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

async function latestT3(): Promise<string> {
  const release = await fetch(T3_RELEASE).then((r) => r.json()).catch(() => ({}));
  return release.tag_name?.replace(/^v/, "") ?? "could not look it up";
}

async function readT3(name: string) {
  const shell = name === LOCAL ? ["bash", "-s"] : [...SSH, name, "bash -s"];
  const out = await $`${shell} < ${new Response(T3_PROBE)}`.nothrow().quiet().text();
  const lines = out.replaceAll(/\/(home|Users)\/daniel\//g, "~/").trim().split("\n");
  const facts = Object.fromEntries(lines.map((l) => l.split(/=(.*)/).map((part) => part.trim())));
  return { name, answered: out !== "", ...facts } as { name: string; answered: boolean } & T3Facts;
}

function hasFailed({ table, checks = [] }: Section): boolean {
  return table.flat().includes(MARK.bad) || checks.some((c) => c.offenders.length > 0);
}

function print({ title, table: [header, ...rows], checks = [], notes = [] }: Section) {
  console.log(`# ${title}\n`);
  const widths = header.map((_, i) => Math.max(...[header, ...rows].map((r) => Bun.stringWidth(r[i]))));
  const line = widths.map((w) => "-".repeat(w));
  for (const row of [header, line, ...rows]) console.log(tableRow(row, widths));
  console.log();
  for (const { label, offenders, unknown } of checks) {
    console.log(`- ${unknown ? MARK.unknown : offenders.length ? MARK.bad : MARK.ok} ${label}`);
    for (const offender of offenders) console.log(`  - ${offender}`);
  }
  for (const note of notes) console.log(`- ${note}`);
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
