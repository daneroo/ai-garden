#!/usr/bin/env bun
// Times each word of a known text in a recording of it, for the film's highlight.
// usage: align.ts <recording> <text.txt> <model dir> <out name, without extension>
// Writes <out>.wav, levelled for the film, and <out>.md, one word per line: number, from, to.
// Also <out>.vtt, one cue per verse, and <out>.words.vtt, one cue per word.
import { $ } from "bun";

type Timed = { text: string; from: number };
type Silence = { from: number; to: number };
type Word = { text: string; from: number; to: number };

// Whisper reports a word slightly after it starts; where a pause comes first, the pause's end is exact.
const LAG_S = 0.1;
const SNAP_S = 0.45;

const [recording, textFile, models, out] = Bun.argv.slice(2);
if (!recording || !textFile || !models || !out) throw new Error("usage: align.ts <recording> <text> <model dir> <out>");
await main(recording, textFile, models, out);

async function main(recording: string, textFile: string, models: string, out: string) {
  const verses = (await Bun.file(textFile).text()).trim().split("\n");
  const known = verses.flatMap((verse) => verse.split(" "));
  await $`ffmpeg -v error -y -i ${recording} -af loudnorm=I=-18:TP=-3 -ar 48000 -ac 2 ${out}.wav`;
  const length = Number(await $`ffprobe -v error -show_entries format=duration -of csv=p=0 ${out}.wav`.text());
  const heard = await transcribe(recording, `${models}/ggml-small.bin`);
  const pauses = await findSilences(recording);
  const words = withEnds(snapToPauses(match(known, heard), pauses), pauses, length);
  check(words);
  const lines = words.map((w, i) => `- ${i + 1}: ${w.from.toFixed(2)} ${w.to.toFixed(2)}`);
  await Bun.write(`${out}.md`, `# Word times, in seconds from the start of the recording\n\n${lines.join("\n")}\n`);
  await Bun.write(`${out}.vtt`, vtt(byVerse(verses, words)));
  await Bun.write(`${out}.words.vtt`, vtt(words));
  console.log(words.map((w) => `${w.text}@${w.from.toFixed(2)}`).join(" "));
}

function byVerse(verses: string[], words: Word[]): Word[] {
  let first = 0;
  return verses.map((text) => {
    const own = words.slice(first, (first += text.split(" ").length));
    return { text, from: own[0]!.from, to: own.at(-1)!.to };
  });
}

function vtt(cues: Word[]): string {
  return ["WEBVTT", ...cues.map((c) => `${clock(c.from)} --> ${clock(c.to)}\n${c.text}`)].join("\n\n") + "\n";
}

function clock(s: number): string {
  return new Date(Math.round(s * 1000)).toISOString().slice(11, 23);
}

async function transcribe(recording: string, model: string): Promise<Timed[]> {
  const base = `/tmp/align-${process.pid}`;
  await $`ffmpeg -v error -y -i ${recording} -ar 16000 -ac 1 ${base}.wav`;
  // -dtw gives precise times, but only without flash attention (-nfa).
  await $`whisper-cli -m ${model} -l fr -np -nfa -dtw small -ojf -of ${base} -f ${base}.wav`.quiet();
  const json = await Bun.file(`${base}.json`).json();
  await $`rm ${base}.wav ${base}.json`;
  const words: Timed[] = [];
  for (const token of json.transcription.flatMap((s: any) => s.tokens)) {
    if (token.text.startsWith("[_")) continue;
    const last = words.at(-1);
    if (!last || /^[\s-]/.test(token.text)) words.push({ text: token.text, from: token.t_dtw / 100 });
    else last.text += token.text;
  }
  return words.filter((w) => letters(w.text));
}

/** Pauses between words. Shorter silences are only the closed lips or tongue of a "p" or a "t". */
async function findSilences(recording: string): Promise<Silence[]> {
  const log = (await $`ffmpeg -hide_banner -i ${recording} -af silencedetect=noise=-38dB:d=0.18 -f null -`.quiet()).stderr.toString();
  const times = (edge: string) => [...log.matchAll(new RegExp(`silence_${edge}: ([0-9.]+)`, "g"))].map((m) => Number(m[1]));
  const ends = times("end");
  return times("start").map((from, i) => ({ from, to: ends[i] ?? Infinity }));
}

/**
 * Pairs known words with heard ones, in order. One known word may have been heard as two ("Caïn": "qu'à un"),
 * or two as one ("Lorsque avec": "Lorsqu'avec"). A heard word that is not in the text is skipped.
 */
function match(known: string[], heard: Timed[]): Timed[] {
  const SKIP = 0.8;
  const MERGE = 0.1;
  const PAIRINGS = [[1, 1], [1, 2], [2, 1]] as const;
  const text = (words: string[]) => words.join("");
  const sounds = (h: number, n: number) => text(heard.slice(h, h + n).map((w) => w.text));
  // cost[k][h]: the best price to pair known words from k on with heard words from h on.
  const cost = Array.from({ length: known.length + 1 }, () => new Float64Array(heard.length + 1).fill(Infinity));
  const move = known.map(() => new Int8Array(heard.length + 1).fill(-1));
  for (let h = 0; h <= heard.length; h++) cost[known.length]![h] = (heard.length - h) * SKIP;
  for (let k = known.length - 1; k >= 0; k--) {
    for (let h = heard.length - 1; h >= 0; h--) {
      let best = cost[k]![h + 1]! + SKIP;
      for (const [i, [ours, theirs]] of PAIRINGS.entries()) {
        if (k + ours > known.length || h + theirs > heard.length) continue;
        const unlike = difference(text(known.slice(k, k + ours)), sounds(h, theirs)) * ours;
        const price = unlike + (i > 0 ? MERGE : 0) + cost[k + ours]![h + theirs]!;
        if (price < best) [best, move[k]![h]] = [price, i];
      }
      cost[k]![h] = best;
    }
  }
  if (cost[0]![0] === Infinity) throw new Error("the recording has far fewer words than the text");
  const pairs: Timed[] = [];
  for (let k = 0, h = 0; k < known.length; ) {
    const pairing = PAIRINGS[move[k]![h]!];
    if (!pairing) { h++; continue; }
    const [ours, theirs] = pairing;
    const [first, second] = known.slice(k, k + ours);
    if (difference(text(known.slice(k, k + ours)), sounds(h, theirs)) > 0.5) {
      console.log(`unsure: "${known.slice(k, k + ours).join(" ")}" heard as "${sounds(h, theirs).trim()}" at ${heard[h]!.from} s`);
    }
    const from = heard[h]!.from;
    pairs.push({ text: first!, from });
    if (second) {
      // Two words in one: the second starts in proportion to its letters.
      const share = letters(first!).length / letters(first! + second).length;
      pairs.push({ text: second, from: from + share * Math.min(0.9, (heard[h + 1]?.from ?? from + 0.6) - from) });
    }
    k += ours;
    h += theirs;
  }
  return pairs;
}

function snapToPauses(words: Timed[], pauses: Silence[]): Timed[] {
  return words.map((w) => {
    const pause = pauses.find((p) => w.from >= p.from && w.from - p.to <= SNAP_S && w.from - p.to > -SNAP_S);
    const firstAfter = pause && !words.some((o) => o.from >= pause.from && o.from < w.from);
    return { ...w, from: firstAfter ? pause.to : Math.max(0, w.from - LAG_S) };
  });
}

function withEnds(words: Timed[], pauses: Silence[], length: number): Word[] {
  return words.map((w, i) => {
    const next = words[i + 1]?.from ?? length;
    const pause = pauses.find((p) => p.from > w.from + 0.05 && p.from < next);
    return { ...w, to: pause?.from ?? next };
  });
}

function check(words: Word[]) {
  for (const [i, w] of words.entries()) {
    const before = words[i - 1];
    if (w.to <= w.from || (before && w.from < before.to - 0.001)) throw new Error(`bad times at "${w.text}" ${w.from}-${w.to}`);
  }
}

/** How unlike two words are, from 0 to 1: edit distance over length, letters only, accents ignored. */
function difference(a: string, b: string): number {
  const [x, y] = [letters(a), letters(b)];
  let row = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (let i = 1; i <= x.length; i++) {
    const next = [i];
    for (let j = 1; j <= y.length; j++) {
      next.push(Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (x[i - 1] === y[j - 1] ? 0 : 1)));
    }
    row = next;
  }
  return row[y.length]! / Math.max(x.length, y.length, 1);
}

function letters(s: string): string {
  return s.replace(/œ/gi, "oe").normalize("NFD").replace(/[^a-z]/gi, "").toLowerCase();
}
