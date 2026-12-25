// A five-string banjo, worked out rather than recorded: five steel strings, a two-gram bridge, and a
// drum head to stand it on. There isn't a sample in here. The measurements are a real banjo's, a Deering
// Eagle II, from Woodhouse, Politzer & Mansour, "Acoustics of the banjo: measurements and sound synthesis",
// Acta Acustica 5, 15 (2021), https://doi.org/10.1051/aacus/2021009, Tables 1 and 2.
//
// Every string is a wave running down a wire and back. Where it meets the bridge it shoves the head, and
// the head shoves back on all five strings at once: that is why a banjo rings when you only touch one.
// No DOM and no Web Audio in this file, so node can run it too.   -- blu

const TAU = 2 * Math.PI;
const AIR = 1.2;                                                   // kg/m3
const STEEL = 2.0e11;                                              // Young's modulus, Pa

// Tension, bridge weight and placement are set up for this tune: I tried nine hundred and kept the one that lets
// its notes ring the most alike. They all sit inside what the paper gives for the real thing.
export const HEAD = { radius: 0.134, density: 0.30, tension: 4980 };                 // m, kg/m2, N/m
export const BRIDGE = { mass: 0.00228, foot: 0.036, at: 0.0482, stiffness: 27400 };  // kg, m from middle foot to outer, m off centre, N/m
// diameter m, length m, tension N, impedance N s/m, open note, and where its corner of the bridge likes to
// ring, Hz. String 5 is the short one with the drone on it.
export const STRINGS = [null,
  { d: 0.25e-3, L: 0.67, T: 60.7, Z: 0.154, open: 62, hill: 3200 },
  { d: 0.28e-3, L: 0.67, T: 51.9, Z: 0.157, open: 59, hill: 4200 },
  { d: 0.33e-3, L: 0.67, T: 45.7, Z: 0.174, open: 55, hill: 5000 },
  { d: 0.53e-3, L: 0.67, T: 56.5, Z: 0.287, open: 50, hill: 4200 },
  { d: 0.24e-3, L: 0.50, T: 54.5, Z: 0.139, open: 67, hill: 3200 },
];
// The air shut up in the pot drags the head's lowest note down. A picker tunes the head so that note sits between
// the ones they need, or it swallows whatever lands on it. This puts it on D sharp, which nobody in this tune plays.
const POT = 0.878;
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

function bessel(m, x) {                                            // J_m(x), by its integral
  let s = 0; const N = 240;
  for (let i = 0; i < N; i++) { const t = Math.PI * (i + 0.5) / N; s += Math.cos(m * t - x * Math.sin(t)); }
  return s / N;
}

// The head's own notes: every way a drum can wobble that the bridge can get a purchase on.
export function headModes(top = 2600, head = HEAD, bridge = BRIDGE) {
  const { radius: a, density, tension } = head, c = Math.sqrt(tension / density), modes = [];
  for (let m = 0; m < 40; m++) {
    let found = 0;
    for (let x = Math.max(0.5, m), step = 0.05, was = bessel(m, x); x < 40; x += step) {
      const now = bessel(m, x + step);
      if (was * now < 0) {
        let lo = x, hi = x + step, flo = was;
        for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2, f = bessel(m, mid); if (f * flo > 0) { lo = mid; flo = f; } else hi = mid; }
        const j = (lo + hi) / 2, k = j / a, heavy = density + 2 * AIR / k;   // the head, and the air it carries along
        const f = c * k * Math.sqrt(density / heavy) / TAU * (m || found ? 1 : POT);
        if (f > top) break;
        found++;
        let push = 0;
        for (const y of [-bridge.foot, 0, bridge.foot]) {
          const r = Math.hypot(bridge.at, y), th = Math.atan2(y, bridge.at);
          push += bessel(m, k * r) * Math.cos(m * th) / 3;
        }
        const mass = heavy * Math.PI * a * a * (m ? 0.5 : 1) * bessel(m + 1, j) ** 2;
        // The round, simple shapes shout and are soon done; the busy ones keep more to themselves.
        const loss = 0.02 + 0.06 * Math.exp(-0.6 * m) * Math.min(1, 500 / f);
        modes.push({ m, n: found, f, push, mass, loss });
      }
      was = now;
    }
    if (!found) break;
  }
  return modes;
}

// The bridge gives a little, differently at every pitch, and that pulls the notes off true. This is what each
// string and fret needs to come back in tune, in cents: a compensated bridge, found by playing every note and measuring.
export const SETUP = [
  [],
  [-1, -0.5, -1, -0.5, 1, 4, 1.5, 4.5, 6, -2, -5, -2, -2.5, 0.5, -2],
  [-0.5, 1, -5, -1.5, -0.5, -1, -1, 1, 4.5, 3.5, 4.5, 6.5, -6.5, -5, -2.5],
  [3, 2, 3, 1, 1.5, 1, -7, -2, -0.5, -1.5, -1, 1.5, 4.5, 4, 6],
  [2, 5, -3.5, -1.5, 1.5, 9.5, 4.5, 5, 2, 3.5, 3, 0.5, -4, -1, -2.5],
  [3.5],
];

const SIDE = 0.22;            // how much of a string's side-to-side swing the bridge can hear
const MASK = 4095;

export class Banjo {
  // capo 2 is open A: E3 A3 C#4 E4, and the drone up at A4
  constructor(sr = 44100, { capo = 2, clang = 1, snap = 2, trim = SETUP } = {}) {
    this.sr = sr; this.snap = snap; this.capo = capo; this.now = 0; this.queue = [];
    const T = 1 / sr, F = (n) => new Float64Array(n);
    // the head
    const modes = headModes(), n = modes.length;
    this.b0 = F(n); this.a1 = F(n); this.a2 = F(n); this.m1 = F(n); this.m2 = F(n); this.B0 = 0;
    modes.forEach((q, i) => {
      const w = TAU * q.f, K = Math.tan(w * T / 2), d = 1 + q.loss * K + K * K;
      this.b0[i] = K / d * q.push * q.push / (q.mass * w);
      this.a1[i] = 2 * (K * K - 1) / d; this.a2[i] = (1 - q.loss * K + K * K) / d;
      this.B0 += this.b0[i];
    });
    // the bridge: a mass on a spring, and most of the spring is the strings leaning on it
    this.am = 2 * BRIDGE.mass / T; this.as = BRIDGE.stiffness * T / 2;
    this.V = 0; this.Fm = 0; this.Fs = 0;
    // ten waves: each string swings up and down (0-4), which the head hears, and side to side (5-9), which it half hears
    this.buf = Array.from({ length: 10 }, () => F(MASK + 1)); this.at = 0;
    for (const k of ['N', 'lp', 'g', 'a', 'choke', 'w', 'Z', 'bend', 'hb', 'ha1', 'ha2', 'h1', 'h2', 'u', 'beta', 'alpha', 'force', 'spot']) this[k] = F(10);
    for (let j = 0; j < 10; j++) {
      const p = STRINGS[j % 5 + 1], w = this.w[j] = j < 5 ? 1 : SIDE;
      this.Z[j] = p.Z; this.choke[j] = 1;
      this.bend[j] = clang * 0.5 * STEEL * Math.PI * p.d * p.d / 4 / p.T * 0.24 / (p.L + 0.1);   // the bridge moves, the string stretches, the pitch goes with it
      const K = Math.tan(Math.PI * p.hill * T), loss = 0.35, d = 1 + loss * K + K * K;
      this.hb[j] = 0.045 * w * loss * K / d; this.ha1[j] = 2 * (K * K - 1) / d; this.ha2[j] = (1 - loss * K + K * K) / d;
      this.alpha[j] = w / (1 + this.hb[j] * p.Z);
    }
    let Q = 0; for (let j = 0; j < 10; j++) Q += this.w[j] * this.Z[j] * this.alpha[j];
    this.over = 1 / (Q + this.am + this.as + 1 / this.B0);
    this.frets = [0, 0, 0, 0, 0, 0];
    this.trim = trim;                                               // [string][fret], cents
    this.hand = Array.from({ length: 6 }, () => null);               // the pick in flight on each string
    for (let s = 1; s <= 5; s++) this.fret(s, 0);
    // what reaches your ear leans to the treble, about f^0.4 more than the bridge moves
    this.tilt = [[150, 307], [900, 1843], [5400, 11058]].map(([z, p]) => ({ z: Math.exp(-TAU * z * T), p: Math.exp(-TAU * p * T), x: 0, y: 0 }));
    this.dcx = 0; this.dcy = 0;
  }

  note(s, fret) { return STRINGS[s].open + this.capo + fret; }

  // Put a finger down, or lift it: from here on the string is a new length.
  fret(s, fret) {
    this.frets[s] = fret;
    const f = hz(this.note(s, fret)) * 2 ** ((this.trim ? this.trim[s][fret] || 0 : 0) / 1200), sr = this.sr;
    // What the wire loses by itself: to the air, more of it the higher you go, and to a fingertip if there is one.
    const keeps = (h) => Math.exp(-(1.2 + 0.075 * Math.sqrt(h) + (fret ? 1.1 : 0)) / 2 / f);
    const lo = keeps(f), r = keeps(6000) / lo, c = Math.cos(TAU * 6000 / sr);
    // the one-pole low pass whose gain at 6 kHz is r: (1-a)^2 = r^2 (1 - 2ac + a^2)
    const A = 1 - r * r, B = -2 * (1 - r * r * c), D = Math.max(0, B * B - 4 * A * A);
    const a = A < 1e-12 ? 0 : (-B - Math.sqrt(D)) / (2 * A), w = TAU * f / sr;
    const late = a ? Math.atan2(a * Math.sin(w), 1 - a * Math.cos(w)) / w : 0;     // the low pass's own delay
    for (const j of [s - 1, s + 4]) { this.a[j] = a; this.g[j] = lo; this.N[j] = sr / f - late; }
  }

  // n: { t seconds, s string 1-5, f fret, v 0..1, how: 'pick' | 'hammer' | 'pull' | 'slide' | 'stop', near: metres from the bridge }
  play(notes) {
    for (const n of notes) {
      const at = Math.round(n.t * this.sr), how = n.how || 'pick';
      if (how === 'pick') this.queue.push({ at: at - Math.round(0.004 * this.sr), do: 'touch', n, go: at });
      else if (how === 'slide') {
        const from = n.from, steps = Math.abs(n.f - from), dir = Math.sign(n.f - from), span = (n.over || 0.05) * this.sr;
        for (let i = 1; i <= steps; i++) this.queue.push({ at: Math.round(at + span * (i / steps)), do: 'land', n: { ...n, f: from + dir * i, v: (n.v || 0.5) * 0.1 } });
      } else this.queue.push({ at, do: how === 'stop' ? 'stop' : 'land', n });
    }
    this.queue.sort((a, b) => a.at - b.at);
  }

  begin(e) {
    const { n } = e, s = n.s, far = STRINGS[s].L * 2 ** (-(this.capo + n.f) / 12);
    if (e.do === 'stop') { for (const j of [s - 1, s + 4]) this.choke[j] = 0.55; return; }
    if (n.f !== this.frets[s]) this.fret(s, n.f);
    const pick = e.do === 'touch';
    const near = pick ? Math.min(n.near || 0.065, far * 0.4) : far * (n.how === 'pull' ? 0.93 : 0.97);
    this.hand[s] = {
      go: pick ? e.go : this.now + Math.round(0.0015 * this.sr), start: this.now,
      hard: (pick ? 1.5 : n.how === 'pull' ? 0.95 : 0.55) * (n.v ?? 0.8),      // newtons, near enough
      off: Math.max(2, (n.soft || (pick ? 0.00010 : 0.0004)) * this.sr),       // how quick the string gets away from the pick
      lean: pick ? 0.35 : 0.2,
    };
    for (const j of [s - 1, s + 4]) { this.spot[j] = this.N[j] * near / (2 * far); this.choke[j] = pick ? 0.3 : 0.9; }
  }

  // The next n samples.
  render(n) {
    const out = new Float32Array(n), { buf, N, lp, g, a, choke, w, Z, bend, hb, ha1, ha2, h1, h2, u, beta, alpha, b0, a1, a2, m1, m2, force, spot, am, as, over, queue, hand, tilt, snap } = this;
    const M = b0.length, iB0 = 1 / this.B0, k = BRIDGE.stiffness;
    let { V, Fm, Fs, at, now, dcx, dcy } = this;
    for (let i = 0; i < n; i++, now++) {
      this.now = now;
      while (queue.length && queue[0].at <= now) this.begin(queue.shift());
      for (let s = 1; s <= 5; s++) {
        const h = hand[s]; if (!h) continue;
        let f = 0;
        if (now < h.go) { const q = (now - h.start) / Math.max(1, h.go - h.start); f = h.hard * q * q; }
        else if (now < h.go + h.off) { f = h.hard * 0.5 * (1 + Math.cos(Math.PI * (now - h.go) / h.off)); choke[s - 1] = choke[s + 4] = 1; }
        else { hand[s] = null; choke[s - 1] = choke[s + 4] = 1; }
        force[s - 1] = f; force[s + 4] = f * h.lean;
      }
      // what each string brings back to the bridge
      const x = Fs / k;
      let P = 0;
      for (let j = 0; j < 10; j++) {
        const line = buf[j], r = at - N[j] * (1 + bend[j] * x) + 4096, i0 = Math.floor(r), q = r - i0;
        const y0 = line[(i0 - 1) & MASK], y1 = line[i0 & MASK], y2 = line[(i0 + 1) & MASK], y3 = line[(i0 + 2) & MASK];
        // four-point Lagrange
        const c0 = -q * (q - 1) * (q - 2) / 6, c1 = (q + 1) * (q - 1) * (q - 2) / 2, c2 = -(q + 1) * q * (q - 2) / 2, c3 = (q + 1) * q * (q - 1) / 6;
        lp[j] = (1 - a[j]) * (c0 * y0 + c1 * y1 + c2 * y2 + c3 * y3) + a[j] * lp[j];
        const v = u[j] = g[j] * choke[j] * lp[j];
        beta[j] = (h1[j] + 2 * hb[j] * Z[j] * v) / (1 + hb[j] * Z[j]);
        P += w[j] * Z[j] * (2 * v - beta[j]);
      }
      // the bridge and the head answer together
      let S = 0; for (let m = 0; m < M; m++) S += m1[m];
      const V1 = V;
      V = (P + am * V1 + Fm - Fs - as * V1 + S * iB0) * over;
      Fm = am * (V - V1) - Fm; Fs += as * (V + V1);
      const Fh = (V - S) * iB0;
      for (let m = 0; m < M; m++) { const y = b0[m] * Fh + m1[m]; m1[m] = m2[m] - a1[m] * y; m2[m] = -b0[m] * Fh - a2[m] * y; }
      // and send the waves back out
      let crack = 0;
      for (let j = 0; j < 10; j++) {
        const Vj = alpha[j] * V + beta[j], Fj = Z[j] * (2 * u[j] - Vj), line = buf[j];
        const y = hb[j] * Fj + h1[j]; h1[j] = h2[j] - ha1[j] * y; h2[j] = -hb[j] * Fj - ha2[j] * y; crack += w[j] * y;
        line[at] = u[j] - Vj;
        if (force[j]) {                                     // the pick, pushing the wire both ways from where it sits
          const v = force[j] / (2 * Z[j]);
          let r = at - spot[j] + 4096, i0 = Math.floor(r), q = r - i0;
          line[i0 & MASK] -= v * (1 - q); if (((i0 + 1) & MASK) !== ((at + 1) & MASK)) line[(i0 + 1) & MASK] -= v * q;
          r = at - (N[j] - spot[j]) + 4096; i0 = Math.floor(r); q = r - i0;
          line[i0 & MASK] += v * (1 - q); line[(i0 + 1) & MASK] += v * q;
        }
      }
      at = (at + 1) & MASK;
      let y = V + snap * crack;                             // the thump of the head, and the crack of the bridge
      for (const f of tilt) { const o = y - f.z * f.x + f.p * f.y; f.x = y; f.y = o; y = o; }
      dcy = y - dcx + 0.998 * dcy; dcx = y;
      out[i] = dcy;
    }
    Object.assign(this, { V, Fm, Fs, at, now, dcx, dcy });
    return out;
  }
}
