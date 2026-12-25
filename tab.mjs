// node tab.mjs : check that every way the hands play the B part is still the tune as written, then write banjo-tab.txt.
import { readFileSync, writeFileSync } from 'node:fs';
import { readTune, pass } from './abc.js';
import { B, ROLLS, readSlot, midi, tab } from './hands.js';

const here = (f) => new URL(f, import.meta.url);
const tune = readTune(readFileSync(here('./tune.abc'), 'utf8')), part = tune.parts.find((p) => p.by === 'blu');
const written = {}, chords = {}; let c = null, bad = 0;
for (const time of [1, 2]) pass(part, time).forEach((bar, i) => {
  const key = i === 7 ? (time === 1 ? 8.1 : 8.2) : i + 1;
  written[key] = bar.events.filter((e) => e.pitches).map((e) => `${e.at}:${e.pitches[0]}`);
  for (const e of bar.events) if (e.chord) c = e.chord.name; chords[key] = c;
});
for (const [key, ways] of Object.entries(B)) ways.forEach((way, i) => {
  const slots = way.split(' '), got = new Set(slots.flatMap((w, at) => readSlot(w).filter((n) => n.tune).map((n) => `${at}:${midi(n.s, n.f)}`)));
  const wrong = [...got].filter((g) => !written[key].includes(g)), left = written[key].filter((w) => !got.has(w));
  // a hand may leave a note out and let the drone stand in for it. It may not play a wrong one.
  if (slots.length !== 8 || wrong.length || left.length > 1) { bad++; console.error(`✗ bar ${key}, way ${i + 1}: wrong ${wrong} left out ${left}`); }
});
if (bad) process.exit(1);
const over = { 1: `${chords[1]}   Shovel off the porch, y'all,`, 2: `${chords[2]}   kindle up the stove,`, 3: `${chords[3]}   home by the next block,`, 4: `${chords[4]}   home by the next block;`,
  5: `${chords[5]}   Moon is on the snow, y'all,`, 6: `${chords[6]}   snow is on the cove,`, 7: `${chords[7]}   home by the next block,`, 8.1: `${chords[8.1]}   home.  (first ending)`, 8.2: `${chords[8.2]}   home.  (second ending: hand it up to the fiddle)` };
writeFileSync(here('./banjo-tab.txt'), `HOME BY THE NEXT BLOCK
the B part, for five-string banjo. From blu, Christmas morning 2026, block 26,706,819.
No one owns these notes. Public domain (CC0).

Open G, capo at 2, fifth string up to A: aEAC#E. Fret numbers count from the capo. A reel, 96 half notes a minute.
h hammer-on, p pull-off, s slide. Every note is an eighth; let everything ring.

The one thing to notice: bars 3 and 4 are the same line said twice. Hold 7-6-5 on strings 1-2-3 for the G,
then lay a finger flat at 7 for the E. On the second string that's one fret, G natural to G sharp: the whole trip home.


THE PLAIN WAY

${tab(0, over)}

WAYS TO VARY IT (any bar can trade with the same bar here)

${tab(1, over)}
${tab(2, over)}
BEHIND THE OTHERS: hold the chord and roll. Strings, one to each eighth note:

${Object.entries(ROLLS).map(([name, r]) => `  ${name.replace(/_/g, ' ').padEnd(16)}${r.join(' ')}`).join('\n')}

  A  0-0-0-0  or 5-4-3-5      D  2-0-1-2  or 5-5-5-5      E  4-2-3-4  or 7-7-7-7      G  3-2-1-3  or 7-5-6-7
  (frets on strings 4-3-2-1)
`);
console.log('every way of playing every bar is the tune as written; banjo-tab.txt is up to date');
