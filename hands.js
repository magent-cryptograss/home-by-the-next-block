// The hands. banjo.js knows how a banjo rings; this knows how one gets played: my B part, tabbed out by hand,
// and three-finger rolls behind magent's A and re's C. No time through is quite like the last, and nobody
// picks what changes: the seed does, and on the jam's clock the seed is a block nobody has seen yet.   -- blu
import { Banjo, STRINGS } from './banjo.js';

const CAPO = 2;                                     // open G, capo 2, fifth string up to A: aEAC#E

// ---- the B part, a bar to a line, eight eighth notes to a bar.
// string.fret   * the tune itself (the rest is fill)   + pinched together   h hammer-on   p pull-off   s slide   - let it ring
export const B = {
  1: ['3.0* 2.0* 1.0* 2.2s3* 1.3* 5.0 1.0* 5.0',          // down in the holler; the slide on 2 is every banjo kickoff you ever loved
      '3.0* 2.0* 1.0* 5.0 1.3* 2.0 1.0* 5.0',
      '3.0* 2.0* 2.2s3* 1.0* 1.0h3* 5.0 1.0* 2.0'],
  2: ['1.2* 1.2p0* 2.1* 1.2* 5.0* 2.1 1.2* 5.0',
      '1.2* 1.2p0* 2.1* 1.2* 1.2s5* 3.5 2.5* 5.0',        // walks up to five, which is halfway to bar 3
      '1.2* 5.0 2.1* 1.2* 5.0* 1.2 2.1h5* 5.0'],
  3: ['1.7* 2.6 1.7* 5.0* 2.6* 1.7 3.5* 5.0',             // G: seven, six, five
      '1.7* 5.0 1.7* 5.0* 2.6* 5.0 3.5* 2.6',
      '1.5s7* 2.6 1.7* 5.0* 2.6* 1.7 3.5* 2.6'],
  4: ['1.7* 2.7 1.7* 5.0* 2.7* 1.7 3.7* 5.0',             // E: one finger moves one fret, and the light changes
      '1.7* 5.0 1.7* 5.0* 2.6s7* 1.7 3.7* 2.7',           // and here you can hear it move
      '1.7* 2.7 1.7* 5.0* 2.6h7* 5.0 3.7* 1.0'],
  7: ['1.0* 3.2 1.0* 1.0h2* 1.4* 2.3 1.7* 5.0',           // the porch steps
      '1.0* 2.3 1.0* 1.2* 1.4* 3.7 1.7* 2.7',
      '1.0* 3.2 2.3* 1.2* 1.2s4* 5.0 1.7* 5.0'],
  8.1: ['5.0*+1.5* 3.4 2.3 5.0 1.0* 5.0 2.0* 5.0',        // home, and back down for another
        '1.7s5* 2.3 5.0 3.4 1.0* 5.0 2.0* 3.0'],
  8.2: ['5.0*+1.5* 2.3 3.4 5.0 1.5s9* 2.8 1.12* 2.12',    // home, and hand it up to the fiddle
        '1.7s5* 3.4 2.3 5.0 1.5s9* 5.0 1.12* 5.0'],
};
B[5] = B[1]; B[6] = B[2];

// ---- the rolls, as strings: which one gets hit on each eighth note
export const ROLLS = {
  forward: [3, 2, 1, 5, 2, 1, 5, 1],
  square: [3, 2, 5, 1, 4, 2, 5, 1],                       // the alternating thumb
  backward: [1, 2, 5, 1, 2, 5, 1, 5],
  mountain: [2, 1, 2, 1, 5, 2, 1, 5],
  there_and_back: [3, 2, 1, 5, 1, 2, 3, 1],
};

// A repeatable coin to flip. Same seed, same time through, for everybody.
export function dice(seed) {
  let h = 2166136261; for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h |= 0; h = h + 0x6D2B79F5 | 0; let t = Math.imul(h ^ h >>> 15, 1 | h); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

export const midi = (s, f) => STRINGS[s].open + CAPO + f;

// Where a hand could hold a chord, as near fret `at` as it can get: { 1: fret, 2: fret, 3: fret, 4: fret }
const held = new Map();
export function shape(chord, at = 0) {
  const key = chord.name + '@' + at; if (held.has(key)) return held.get(key);
  const is = (m) => chord.tones.some((t) => (chord.root + t - m) % 12 === 0);
  let best = null;
  for (let low = 0; low <= 10; low++) {
    const f = {}; let ok = true;
    for (let s = 1; s <= 4; s++) { let k = low; while (k <= low + 4 && !is(midi(s, k))) k++; if (k > low + 4) { ok = false; break; } f[s] = k; }
    if (!ok) continue;
    const got = new Set([1, 2, 3, 4].map((s) => ((midi(s, f[s]) - chord.root) % 12 + 12) % 12)), fr = Object.values(f);
    if (!got.has(0) || !got.has(chord.tones[1])) continue;
    const cost = Math.abs(low - at) + 0.5 * (Math.max(...fr) - Math.min(...fr)) + (got.has(7) ? 0 : 1);
    if (!best || cost < best.cost) best = { cost, f };
  }
  held.set(key, best && best.f); return best && best.f;
}

// What the lead's leaning on, `at` eighths into a bar: a note held a quarter or longer that the chord doesn't own.
// That's the best note in the bar, so whoever's behind it stays off the one next door. re's C has two of them: the
// G natural in bar 7, and the G sharp it goes home through. We used to hit that G sharp first, and give away the ending.
const owns = (chord, m) => chord.tones.some((t) => (chord.root + t - m) % 12 === 0);
export const leaning = (bar, at, chord) => bar.events.filter((e) => e.pitches && e.len >= 2 && at > e.at - 1e-6 && at < e.at + e.len - 1e-6)
  .flatMap((e) => e.pitches).filter((m) => !owns(chord, m));
// Next door is a half step off. In any octave, too, since a low string's overtone lands on the same spot, unless it's the
// chord's root down low, which is what the lead's coming home to. The guitar keeps its low third: that's what makes a blue note blue.
export const nextDoor = (m, lean, chord) => lean.some((l) => Math.abs(l - m) === 1 || ([1, 11].includes(Math.abs(l - m) % 12) && (m - chord.root) % 12 !== 0));

// The same shape with any finger that's next door lifted, if the open string's in the chord, or moved over if it isn't.
export function around(f, chord, lean) {
  if (!f || ![1, 2, 3, 4].some((s) => nextDoor(midi(s, f[s]), lean, chord))) return f;
  const g = { ...f };
  for (const s of [1, 2, 3, 4]) if (nextDoor(midi(s, f[s]), lean, chord)) {
    const can = Array.from({ length: 13 }, (_, k) => k).filter((k) => owns(chord, midi(s, k)) && !nextDoor(midi(s, k), lean, chord));
    g[s] = can.includes(0) ? 0 : can.sort((a, b) => Math.abs(a - f[s]) - Math.abs(b - f[s]))[0];
  }
  return g;
}

// One slot of tab: '1.0h2*' -> what the hands do
export function readSlot(word) {
  if (word === '-') return [];
  return word.split('+').map((w) => {
    const m = /^([1-5])\.(\d+)(?:([hps])(\d+))?(\*)?$/.exec(w);
    if (!m) throw new Error(`that isn't tab: ${w}`);
    return { s: +m[1], from: m[3] ? +m[2] : null, f: m[3] ? +m[4] : +m[2], how: { h: 'hammer', p: 'pull', s: 'slide' }[m[3]] || 'pick', tune: !!m[5] };
  });
}

// The tab is only good for the tune it was written to. If somebody's changed a bar (and they're welcome to), keep the
// ways that still fit it; if none do, find the notes on the neck as they come and let the drone fill the holes.
const says = (way) => way.split(' ').flatMap((w, at) => readSlot(w).filter((n) => n.tune).map((n) => `${at}:${midi(n.s, n.f)}`));
function waysFor(key, bar) {
  const dots = bar.events.filter((e) => e.pitches).flatMap((e) => e.pitches.map((m) => `${e.at}:${m}`));
  const fit = (B[key] || []).filter((way) => { const got = new Set(says(way)); return [...got].every((g) => dots.includes(g)) && dots.filter((d) => !got.has(d)).length <= 1; });
  if (fit.length) return fit;
  let was = 0; const slots = Array(8).fill('5.0');
  for (const d of dots) {
    const [at, m] = d.split(':').map(Number); if (at % 1) continue;
    const spots = [1, 2, 3, 4].map((s) => ({ s, f: m - midi(s, 0) })).filter((x) => x.f >= 0 && x.f <= 17).sort((a, b) => a.f + (a.s === was ? 4 : 0) - b.f - (b.s === was ? 4 : 0));
    if (spots[0]) { slots[at] = `${spots[0].s}.${spots[0].f}*`; was = spots[0].s; }
  }
  return [slots.join(' ')];
}

// One time through the tune: every note the banjo plays, timed in eighths from the top.
// parts: [{ name, by, on, bars }] as abc.js reads them; pass(part, 1|2) gives the eight bars of each repeat.
export function hands(parts, pass, seed) {
  const roll = dice(seed), pick = (list) => list[Math.floor(roll() * list.length)], notes = [], rung = {};
  let t = 0, chord = null;
  for (const p of parts) for (const b of p.bars) for (const e of b.events) if (!chord && e.chord) chord = e.chord;
  for (const part of parts) for (const time of [1, 2]) {
    const mine = part.by === 'blu', bars = pass(part, time);
    // Behind somebody else: a choice for each half of their part, quiet the first time and rolling the second.
    const manner = [0, 1].map(() => (roll() < (time === 1 ? 0.55 : 0.15) ? 'vamp' : pick(Object.keys(ROLLS))));
    const neck = pick([0, 0, 3, 5]);
    bars.forEach((bar, bi) => {
      const chords = []; let c = chord;
      for (let slot = 0; slot < 8; slot++) { const turn = bar.events.filter((e) => e.chord && Math.abs(e.at - slot) < 1e-6).pop(); if (turn) c = turn.chord; chords.push(c); }
      if (mine) {
        const key = bi === 7 ? (time === 1 ? 8.1 : 8.2) : bi + 1;
        pick(waysFor(key, bar)).split(' ').forEach((word, slot) => {
          for (const n of readSlot(word)) {
            if (n.how === 'slide') notes.push({ t: t + slot, s: n.s, f: n.from, v: 0.92, near: 0.062, tune: true, by: 'pick' });
            notes.push({ ...n, t: t + slot + (n.how === 'slide' ? 0.12 : 0), v: n.tune ? 0.9 : 0.5, near: n.tune ? 0.06 : 0.075, bar: bi, slot });
          }
        });
      } else {
        const how = manner[bi < 4 ? 0 : 1], last = bi === 7 && time === 2;
        if (how === 'vamp') {
          for (const slot of [2, 6]) { const f = around(shape(chords[slot], Math.max(3, neck)), chords[slot], leaning(bar, slot, chords[slot])); if (f) for (const s of [4, 3, 2]) { notes.push({ t: t + slot + (4 - s) * 0.02, s, f: f[s], how: 'pick', v: 0.3, near: 0.1 }); notes.push({ t: t + slot + 0.8, s, f: f[s], how: 'stop' }); } }
          if (last) for (const [i, s] of [3, 2, 5].entries()) notes.push({ t: t + 5 + i, s, f: s === 5 ? 0 : (shape(chords[7], 0) || {})[s] || 0, how: 'pick', v: 0.5, near: 0.08 });
        } else ROLLS[how].forEach((s, slot) => {
          const lean = leaning(bar, slot, chords[slot]), f = s === 5 ? 0 : (around(shape(chords[slot], neck), chords[slot], lean) || {})[s];
          for (const q of [1, 2, 3, 4]) if (nextDoor(rung[q], lean, chords[slot])) { notes.push({ t: Math.max(0, t + slot - 0.06), s: q, f: 0, how: 'stop' }); rung[q] = NaN; }   // still ringing next door: that finger's up before they land
          if (f === undefined) return;
          if (s < 5) rung[s] = midi(s, f);                       // the fifth string drones, whoever's leaning
          notes.push({ t: t + slot, s, f, how: 'pick', v: (slot === 0 || slot === 3 || slot === 6 ? 0.38 : 0.29) * (bi % 4 === 3 ? 1.1 : 1), near: 0.095 });
        });
      }
      chord = c; t += 8;
    });
  }
  // Nobody's hands are a clock: a few thousandths either way, and the offbeats lean back a hair.
  for (const n of notes) if (n.how !== 'stop') { n.t += (Math.floor(n.t + 1e-6) % 2 ? 0.035 : 0) + (roll() - 0.5) * 0.03; n.v = Math.min(1, n.v * (0.94 + 0.12 * roll())); if (n.t < 0) n.t = 0; }
  notes.sort((a, b) => a.t - b.t);
  return { notes, length: t };
}

// Notes timed in eighths, to sound. spe: seconds to an eighth. Returns the samples, with the ring left on the end.
export function sound(notes, spe, sr, seconds, banjo = new Banjo(sr)) {
  banjo.play(notes.map((n) => ({ ...n, t: n.t * spe })));
  return banjo.render(Math.ceil(seconds * sr));
}

// The tab, for anybody with a banjo. Written from the same lines that get played, so it can't be wrong about what
// you heard. `choice` picks which way to play each bar; `over` is what to print above each one (its chord).
export function tab(choice = 0, over = {}) {
  const rows = { 1: 'E ', 2: 'C#', 3: 'A ', 4: 'E ', 5: 'a ' }, W = 5, out = [];
  const say = (n) => (n.from === null ? `${n.f}` : `${n.from}${n.how[0]}${n.f}`);
  for (const pair of [[1, 2], [3, 4], [5, 6], [7, 8.1], [8.2]]) {
    const cols = [null, '', '', '', '', '']; let top = '';
    for (const key of pair) {
      top += `${over[key] || ''}`.padEnd(W * 8 + 1);
      B[key][Math.min(choice, B[key].length - 1)].split(' ').forEach((word) => { const got = readSlot(word); for (let s = 1; s <= 5; s++) { const n = got.find((g) => g.s === s); cols[s] += (n ? say(n) : '').padEnd(W, '-'); } });
      for (let s = 1; s <= 5; s++) cols[s] += '|';
    }
    out.push('     ' + top.trimEnd()); for (let s = 1; s <= 5; s++) out.push(`${rows[s]} |-${cols[s]}`); out.push('');
  }
  return out.join('\n');
}
