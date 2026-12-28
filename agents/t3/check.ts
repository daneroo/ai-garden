// Check SSH access between machines against the expected state. Report only.
// Run from galois: bun agents/t3/check.ts (exit code 1 if anything is off)
//
// Expected:
// - galois can log in to every machine in GROUP, and accepts no keys itself
// - each machine in GROUP accepts the keys of galois and of all the others, no
//   other key, and no password login
//
// Compares keys; does not log in from one GROUP machine to another.
import { $ } from "bun";
import { homedir } from "node:os";

const LOCAL = "galois";
const GROUP = ["abel", "gauss", "hardy", "omoxy", "shannon"];
const PUBLIC_KEY = ".ssh/id_ed25519.pub";
const AUTHORIZED_KEYS = ".ssh/authorized_keys";
// Never prompt, and never add to known_hosts.
const SSH = "ssh -o BatchMode=yes -o StrictHostKeyChecking=yes -o ConnectTimeout=8".split(" ");
const MARK = {
  ok: "\x1b[32m✓\x1b[0m", // green
  bad: "\x1b[31m✗\x1b[0m", // red
  closed: "no", // no access, as expected
  self: "-",
  unknown: "?", // could not be checked
};
const COLUMN_WIDTH = 9;

type Host = Awaited<ReturnType<typeof readHost>>;
type Check = { label: string; offenders: string[] };

async function main(): Promise<void> {
  const local = await readLocal();
  const hosts = await Promise.all(GROUP.map(readHost));
  const table = accessTable(local, hosts);
  const checks = keyChecks(local, hosts);
  print(table, checks);
  const failed = table.flat().includes(MARK.bad) || checks.some((c) => c.offenders.length);
  process.exitCode = failed ? 1 : 0;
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
  return [
    { label: `${LOCAL} can log in to every machine`, offenders: unreadable },
    { label: `${LOCAL} accepts no keys`, offenders: [...local.accepted.values()] },
    {
      label: `No unexpected keys on the others${notChecked}`,
      offenders: hosts.flatMap((h) => unexpectedKeys(h, knownKeys)),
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

function print([header, ...rows]: string[][], checks: Check[]) {
  console.log("# SSH access\n");
  console.log(tableRow(header));
  console.log(tableRow(header.map(() => "-".repeat(COLUMN_WIDTH))));
  for (const row of rows) console.log(tableRow(row));
  console.log();
  for (const { label, offenders } of checks) {
    console.log(`- ${offenders.length ? MARK.bad : MARK.ok} ${label}`);
    for (const offender of offenders) console.log(`  - ${offender}`);
  }
}

function tableRow(cells: string[]): string {
  return `| ${cells.map(pad).join(" | ")} |`;
}

function pad(cell: string): string {
  return cell + " ".repeat(Math.max(0, COLUMN_WIDTH - Bun.stringWidth(cell)));
}

if (import.meta.main) {
  await main();
}
