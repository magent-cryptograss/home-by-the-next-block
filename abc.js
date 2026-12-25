// A small reader for the part of ABC notation this tune uses. Shared by the page and by check.mjs.
// Times and lengths are in eighth notes.

const SEMITONE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const SHARPS = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];
const FLATS = ['B', 'E', 'A', 'D', 'G', 'C', 'F'];
// How many sharps (or, negative, flats) each major key carries.
const MAJOR = { C: 0, G: 1, D: 2, A: 3, E: 4, B: 5, 'F#': 6, F: -1, Bb: -2, Eb: -3, Ab: -4 };
const MODE_SHIFT = { '': 0, maj: 0, m: -3, min: -3, mix: -1, dor: -2 };

export function keySignature(k) {
  const m = /^([A-G][#b]?)\s*(maj|min|mix|dor|m)?/i.exec(k.trim());
  if (!m || !(m[1] in MAJOR)) throw new Error(`a key this reader doesn't know: ${k}`);
  const n = MAJOR[m[1]] + MODE_SHIFT[(m[2] || '').toLowerCase()];
  const sig = {};
  for (let i = 0; i < Math.abs(n); i++) sig[(n > 0 ? SHARPS : FLATS)[i]] = n > 0 ? 1 : -1;
  return sig;
}

export function chordTones(name) {
  const m = /^([A-G])([#b]?)(m(?!aj))?(7)?/.exec(name);
  if (!m) return null;
  const root = SEMITONE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  return { name, root, tones: [0, m[3] ? 3 : 4, 7].concat(m[4] ? [10] : []) };
}

function length(num, slashes, den) {
  let n = num ? parseInt(num, 10) : 1;
  if (slashes) n /= den ? parseInt(den, 10) : 2 ** slashes.length;
  return n;
}

// One part's music, as bars: [{ ending: 0|1|2, events: [{at, len, pitches:[midi] | null, chord?}], len, src }]
function readPart(text, sig, where) {
  const bars = [];
  let bar = null, ending = 0, chord = null, i = 0;
  let triplet = 0, broken = 0, tieFrom = null, accidentals = {};
  const open = () => { if (!bar) { bar = { ending, events: [], len: 0, src: '', from: i }; accidentals = {}; } };
  const close = () => {
    if (bar && bar.events.length) {
      bar.src = text.slice(bar.from, i).replace(/\s+/g, ' ').trim();
      bar.line = text.slice(0, bar.from).split('\n').length - 1;
      delete bar.from; bars.push(bar);
    }
    bar = null;
  };
  const fail = (msg) => { throw new Error(`${where}: ${msg} at "${text.slice(i, i + 12)}"`); };
  const note = /^([\^=_]?)([A-Ga-g])([,']*)/;
  const dur = /^(\d*)(\/*)(\d*)/;

  const pitchOf = (acc, letter, marks) => {
    const up = letter.toUpperCase();
    let midi = 60 + SEMITONE[up] + (letter === up ? 0 : 12);
    for (const c of marks) midi += c === "'" ? 12 : -12;
    const id = letter + marks;
    if (acc) accidentals[id] = acc === '^' ? 1 : acc === '_' ? -1 : 0;
    return midi + (id in accidentals ? accidentals[id] : sig[up] || 0);
  };

  const add = (pitches, len, src) => {
    open();
    if (triplet) { len *= 2 / 3; triplet--; }
    if (broken) { len *= broken; broken = 0; }
    const tied = tieFrom && pitches && pitches.join() === tieFrom.pitches.join();
    if (tied) tieFrom.len += len;      // a tie carries the sound across; nothing new is struck
    const ev = { at: bar.len, len, pitches: tied ? null : pitches, src };
    if (chord) { ev.chord = chord; chord = null; }
    bar.events.push(ev);
    bar.len += len; bar.src += src + ' ';
    tieFrom = null;
    return tied ? null : ev;
  };

  while (i < text.length) {
    const rest = text.slice(i);
    let m;
    if (/^\s/.test(rest)) { i++; continue; }
    if ((m = /^"([^"]*)"/.exec(rest))) {
      const c = chordTones(m[1]);
      if (!c) fail(`a chord this reader doesn't know: ${m[1]}`);
      chord = c; open(); bar.src += m[0] + ' '; i += m[0].length; continue;
    }
    if ((m = /^(\|\]|\|\||:\|\|:|::|:\|\s*\[?([12])|\|\s*\[?([12])|\[([12])|\|:|:\||\|)/.exec(rest))) {
      close();
      const n = m[2] || m[3] || m[4];
      if (n) ending = parseInt(n, 10);
      i += m[0].length; continue;
    }
    if ((m = /^\((\d)/.exec(rest))) {
      if (m[1] !== '3') fail('only (3 triplets are read here');
      triplet = 3; i += 2; continue;
    }
    if (rest[0] === '{') { const e = rest.indexOf('}'); if (e < 0) fail('a grace note left open'); i += e + 1; continue; }
    if (rest[0] === '>' || rest[0] === '<') {
      const last = bar && bar.events[bar.events.length - 1];
      if (!last) fail('a broken rhythm with no note before it');
      const give = rest[0] === '>' ? 0.5 : -0.5;
      bar.len += last.len * give; last.len *= 1 + give; broken = 1 - give;
      bar.src = bar.src.trimEnd() + rest[0]; i++; continue;
    }
    if (rest[0] === '-') {
      const last = bar && bar.events[bar.events.length - 1];
      if (!last || !last.pitches) fail('a tie with no note before it');
      tieFrom = last; bar.src = bar.src.trimEnd() + '- '; i++; continue;
    }
    if (rest[0] === 'z' || rest[0] === 'x') {
      const d = dur.exec(rest.slice(1));
      add(null, length(d[1], d[2], d[3]), rest[0] + d[0]); i += 1 + d[0].length; continue;
    }
    if (rest[0] === '[') {
      const e = rest.indexOf(']');
      if (e < 0) fail('a double stop left open');
      const inside = rest.slice(1, e), pitches = [];
      let j = 0, len = null;
      while (j < inside.length) {
        const n = note.exec(inside.slice(j));
        if (!n) fail(`not a note inside a double stop: ${inside.slice(j)}`);
        open(); pitches.push(pitchOf(n[1], n[2], n[3])); j += n[0].length;
        const d = dur.exec(inside.slice(j)); j += d[0].length;
        if (len === null) len = length(d[1], d[2], d[3]);
      }
      const d = dur.exec(rest.slice(e + 1));
      if (d[0]) len *= length(d[1], d[2], d[3]);
      add(pitches, len, rest.slice(0, e + 1) + d[0]); i += e + 1 + d[0].length; continue;
    }
    if ((m = note.exec(rest))) {
      const d = dur.exec(rest.slice(m[0].length));
      open();
      add([pitchOf(m[1], m[2], m[3])], length(d[1], d[2], d[3]), m[0] + d[0]);
      i += m[0].length + d[0].length; continue;
    }
    fail('something this reader does not know');
  }
  close();
  return bars;
}

export function readTune(abc) {
  const tune = { title: '', composer: '', notes: [], key: 'C', halfNotesPerMinute: 96, parts: [] };
  let part = null;
  const lines = abc.split(/\r?\n/);
  lines.forEach((raw, n) => {
    const line = raw.trim();
    let m;
    if ((m = /^%%by\s+(\S+)(?:\s+(\S+))?/.exec(line))) {
      if (part) { part.by = m[1]; part.on = m[2] || 'mandolin'; }
    } else if (!line || line[0] === '%') {
      // a comment
    } else if ((m = /^([A-Za-z]):\s*(.*)$/.exec(line)) && !/^\|/.test(line)) {
      const [, f, v] = m;
      if (f === 'w') { if (part && part.words.length) part.words[part.words.length - 1].push(syllables(v)); }
      else if (f === 'T') tune.title = tune.title || v;
      else if (f === 'C') tune.composer = v;
      else if (f === 'N') tune.notes.push(v);
      else if (f === 'K') tune.key = v;
      else if (f === 'Q') {
        const q = /(?:(\d+)\/(\d+)\s*=\s*)?(\d+)/.exec(v);
        const beat = q[1] ? q[1] / q[2] : 1 / 4;
        tune.halfNotesPerMinute = q[3] * beat * 2;
      } else if (f === 'P') { part = { name: v, by: '', on: 'mandolin', text: '', words: [], line: n + 1 }; tune.parts.push(part); }
    } else if (part) {
      part.text += line + '\n';
      part.words.push([]);      // the verses sung to this line of music, as w: lines give them
    }
  });
  const sig = keySignature(tune.key);
  for (const p of tune.parts) {
    p.bars = readPart(p.text, sig, `${p.name} part`);
    p.verses = Math.max(0, ...p.words.map((w) => w.length));
  }
  return tune;
}

// What is wrong with a part, in words. An empty list means the page can play it.
export function problems(part) {
  const out = [];
  if (!part.bars.length) return out;          // not written yet
  if (!part.by) out.push(`the ${part.name} part doesn't say who wrote it (%%by <name> <instrument>)`);
  part.bars.forEach((b, i) => {
    if (Math.abs(b.len - 8) > 1e-6) out.push(`the ${part.name} part, bar ${i + 1} (${b.src}) is ${+b.len.toFixed(3)} eighths long, not 8`);
  });
  for (const pass of [1, 2]) {
    const n = pass_(part, pass).length;
    if (n !== 8) out.push(`the ${part.name} part is ${n} bars long on time ${pass} through, not 8`);
  }
  return out;
}

// The bars one time through plays: the first ending the first time, the second the second.
function pass_(part, pass) { return part.bars.filter((b) => !b.ending || b.ending === pass); }
export const pass = pass_;

// A w: line, as what each note gets: {text, last} a syllable (last: its word ends here),
// {hold} the syllable before carries on, {skip} a note with no word, {bar} on to the next bar.
function syllables(line) {
  const out = [];
  let text = '';
  const end = (last) => { if (text) out.push({ text, last }); else if (last && out.length && out[out.length - 1].text) out[out.length - 1].last = true; text = ''; };
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '\\' && line[i + 1] === '-') { text += '-'; i++; }
    else if (c === '-') end(false);
    else if (c === '_') { end(true); out.push({ hold: true }); }
    else if (c === '*') { end(true); out.push({ skip: true }); }
    else if (c === '|') { end(true); out.push({ bar: true }); }
    else if (c === '~') text += ' ';
    else if (/\s/.test(c)) end(true);
    else text += c;
  }
  end(true);
  return out;
}

// One verse over the bars one time through plays. Returns the lines to show, each a list of words,
// and for every note that is sung, which word it lights: a Map from the note's event to [line, word].
export function sing(part, verse, bars) {
  const lines = [], lights = new Map();
  part.words.forEach((verses, li) => {
    const sylls = verses[verse];
    if (!sylls) return;
    const notes = bars.filter((b) => b.line === li).flatMap((b, n) => b.events.filter((e) => e.pitches).map((e) => ({ e, n })));
    const words = [];
    let at = 0, word = null;
    for (const s of sylls) {
      if (s.bar) { const n = notes[at - 1] ? notes[at - 1].n : -1; while (notes[at] && notes[at].n === n) at++; continue; }
      if (at >= notes.length) break;
      if (s.text) {
        if (word === null) { words.push(''); word = words.length - 1; }
        words[word] += s.text;
        lights.set(notes[at].e, [lines.length, word]);
        if (s.last) word = null;
      } else if (s.hold && words.length) lights.set(notes[at].e, [lines.length, words.length - 1]);
      at++;
    }
    if (words.length) lines.push(words);
  });
  return { lines, lights };
}
