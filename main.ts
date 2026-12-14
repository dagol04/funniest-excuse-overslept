// The Funniest Excuse You Overslept With — make.fun entry.
//
// The gate: /output/entry.txt must be UTF-8 text of 1 to 120 characters,
// not only white space. The judge compares excuses head to head and weighs,
// most important first: (1) it works as an excuse for oversleeping,
// (2) the comic turn is fresh, (3) it lands in a single reading,
// (4) specific concrete detail, (5) tight, rhythmic wording.
//
// So instead of hard-coding one line, this program keeps the shortlist I
// brainstormed, scores every candidate on those five criteria in that
// order of importance, applies small penalties for the failure modes the
// brief warns about (reheated alarm/Monday groaning, vague wording,
// padding toward the character limit), and deterministically writes the
// winner. Same input, same output, every run: no clock, no randomness,
// no network, no environment secrets.

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const MAX_CHARS = 120;
const MIN_CHARS = 1;

interface Candidate {
  line: string;
  // Hand-scored 0..10 against the judge's published brief, in brief order.
  excuseClarity: number; // does it explain sleeping in / failing to wake?
  freshTurn: number; // a reason not heard before, or a familiar one twisted
  singleRead: number; // setup and punch land inside the one line
  concreteDetail: number; // specific detail over vague groaning
  tightness: number; // every word earns its place, good rhythm
  note: string; // why this candidate made the shortlist
}

const CANDIDATES: Candidate[] = [
  {
    // Tightened from the first draft ("My alarm went off in my dream, I
    // hit snooze there, and dream-me swore we were already at work."):
    // "Sorry," frames it as an excuse delivered to a boss, "snoozed my
    // alarm in my dream" does the setup in six words, and "clocked us
    // in" is a more concrete punch than "swore we were already at work"
    // — dream-me did not just claim it, dream-me handled the paperwork.
    line: "Sorry, I snoozed my alarm in my dream, where dream-me had already clocked us in.",
    excuseClarity: 10,
    freshTurn: 9,
    singleRead: 9,
    concreteDetail: 8,
    tightness: 9,
    note: "Snoozing inside the dream is the twist; 'clocked us in' lands the punch in one reading.",
  },
  {
    line: "My cat pinned my face at dawn, and removing a purring weighted blanket felt illegal.",
    excuseClarity: 8,
    freshTurn: 8,
    singleRead: 9,
    concreteDetail: 9,
    tightness: 8,
    note: "Very concrete and visual, though pet excuses are a crowded field.",
  },
  {
    line: "I dreamed I got ready, commuted, and worked a full shift, so waking up felt like unpaid overtime.",
    excuseClarity: 9,
    freshTurn: 7,
    singleRead: 8,
    concreteDetail: 8,
    tightness: 7,
    note: "Relatable false-awakening, but the dream-shift idea is fairly well travelled.",
  },
  {
    line: "I set twelve alarms; my subconscious unionized overnight and negotiated a later start.",
    excuseClarity: 9,
    freshTurn: 8,
    singleRead: 8,
    concreteDetail: 6,
    tightness: 8,
    note: "Union joke is fresh, yet twelve alarms is a familiar exaggeration.",
  },
  {
    line: "I woke up on time, blinked professionally, and reopened my eyes three hours later.",
    excuseClarity: 9,
    freshTurn: 7,
    singleRead: 9,
    concreteDetail: 7,
    tightness: 9,
    note: "'Blinked professionally' is tight, but there is no real reason given for staying asleep.",
  },
  {
    line: "Sorry, my pillow filed a restraining order against my alarm clock.",
    excuseClarity: 7,
    freshTurn: 7,
    singleRead: 9,
    concreteDetail: 5,
    tightness: 9,
    note: "Short and silly; leans on the reheated pillow-versus-alarm setup.",
  },
  {
    line: "My phone updated overnight and decided 7 a.m. was a suggestion from the old regime.",
    excuseClarity: 8,
    freshTurn: 6,
    singleRead: 8,
    concreteDetail: 7,
    tightness: 8,
    note: "Tech-blame excuses are common; 'old regime' is the only new flavour.",
  },
  {
    line: "I wasn't asleep, I was in a committed staring contest with the inside of my eyelids.",
    excuseClarity: 6,
    freshTurn: 8,
    singleRead: 8,
    concreteDetail: 6,
    tightness: 7,
    note: "Funny image, but it denies sleeping rather than excusing oversleeping.",
  },
];

// Weights follow the brief's priority order: an excuse that fails as an
// excuse loses to any real one, freshness beats polish, and so on.
const WEIGHTS = {
  excuseClarity: 5,
  freshTurn: 4,
  singleRead: 3,
  concreteDetail: 2,
  tightness: 1,
} as const;

// Phrases the brief effectively penalises: vague groaning about alarms,
// mornings and Mondays, and stock excuses a headliner has heard twice.
const CLICHE_PHRASES = [
  "alarm didn't go off",
  "alarm did not go off",
  "monday",
  "traffic",
  "dog ate",
  "power went out",
  "just five more minutes",
  "not a morning person",
];

const VAGUE_WORDS = ["somehow", "something", "stuff", "whatever", "tired", "sleepy"];

function characterCount(text: string): number {
  // Count Unicode code points, matching how a character limit reads,
  // rather than UTF-16 code units.
  return [...text].length;
}

function isGateValid(text: string): boolean {
  const count = characterCount(text);
  return count >= MIN_CHARS && count <= MAX_CHARS && text.trim().length > 0;
}

function clichePenalty(line: string): number {
  const lower = line.toLowerCase();
  let penalty = 0;
  for (const phrase of CLICHE_PHRASES) {
    if (lower.includes(phrase)) penalty += 6;
  }
  return penalty;
}

function vaguePenalty(line: string): number {
  const words = line.toLowerCase().replace(/[^a-z\s]/g, " ").split(/\s+/);
  let penalty = 0;
  for (const word of words) {
    if (VAGUE_WORDS.includes(word)) penalty += 2;
  }
  return penalty;
}

function lengthPenalty(line: string): number {
  // Padding toward the limit earns nothing; a line that needs the full
  // budget usually has a clause that could be cut. Gentle slope only,
  // so a genuinely better long line can still win.
  const count = characterCount(line);
  if (count <= 90) return 0;
  return (count - 90) / 10;
}

function score(candidate: Candidate): number {
  const weighted =
    candidate.excuseClarity * WEIGHTS.excuseClarity +
    candidate.freshTurn * WEIGHTS.freshTurn +
    candidate.singleRead * WEIGHTS.singleRead +
    candidate.concreteDetail * WEIGHTS.concreteDetail +
    candidate.tightness * WEIGHTS.tightness;
  return (
    weighted -
    clichePenalty(candidate.line) -
    vaguePenalty(candidate.line) -
    lengthPenalty(candidate.line)
  );
}

interface Ranked {
  candidate: Candidate;
  total: number;
}

function rank(candidates: Candidate[]): Ranked[] {
  return candidates
    .filter((candidate) => isGateValid(candidate.line))
    .map((candidate) => ({ candidate, total: score(candidate) }))
    .sort((a, b) => {
      if (b.total !== a.total) return b.total - a.total;
      // Deterministic tie-breaks: shorter line first (the contest itself
      // breaks exact ties toward fewer bytes), then lexicographic order
      // so the result never depends on array position alone.
      const byLength =
        characterCount(a.candidate.line) - characterCount(b.candidate.line);
      if (byLength !== 0) return byLength;
      return a.candidate.line < b.candidate.line ? -1 : 1;
    });
}

function pickWinner(candidates: Candidate[]): Candidate {
  const ranked = rank(candidates);
  if (ranked.length === 0) {
    throw new Error("no candidate passes the 1-120 character gate");
  }
  return ranked[0].candidate;
}

function main(): void {
  const winner = pickWinner(CANDIDATES);
  const line = winner.line.trim();
  if (!isGateValid(line)) {
    throw new Error(`winning line fails the gate: ${characterCount(line)} chars`);
  }
  // The grader reads /output/entry.txt. ENTRY_OUTPUT_DIR exists only so
  // the same program can be verified locally without touching /output;
  // it changes where the file lands, never what it contains.
  const outDir = process.env.ENTRY_OUTPUT_DIR ?? "/output";
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, "entry.txt"), line, "utf8");
  console.log(`wrote ${characterCount(line)} characters: ${line}`);
}

main();
