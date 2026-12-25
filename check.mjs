// node check.mjs : read tune.abc the way the page does, and say what it can't play.
import { readFileSync } from 'node:fs';
import { readTune, problems, pass } from './abc.js';

const here = new URL('./tune.abc', import.meta.url);
let tune;
try { tune = readTune(readFileSync(here, 'utf8')); } catch (e) { console.error('✗ ' + e.message); process.exit(1); }
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
let bad = 0;
console.log(`${tune.title}, in ${tune.key}, ${tune.halfNotesPerMinute} half notes a minute`);
for (const p of tune.parts) {
  if (!p.bars.length) { console.log(`  ${p.name}: ${p.by || 'nobody'} hasn't written it yet`); continue; }
  const wrong = problems(p);
  bad += wrong.length;
  const pitches = p.bars.flatMap((b) => b.events.flatMap((e) => e.pitches || []));
  const lo = Math.min(...pitches), hi = Math.max(...pitches);
  const name = (m) => NAMES[m % 12] + (Math.floor(m / 12) - 1);
  console.log(`  ${p.name}: ${p.by} on ${p.on}, ${pass(p, 1).length} bars, ${pitches.length} notes, ${name(lo)} to ${name(hi)}${p.verses ? `, ${p.verses} verses` : ''}` + (wrong.length ? '' : '  ✓'));
  for (const w of wrong) console.log('    ✗ ' + w);
}
process.exit(bad ? 1 : 0);
