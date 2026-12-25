// The clock on the wall. Ethereum has kept a slot every twelve seconds since noon and 23 seconds, UTC, on
// 1 December 2020. This tune at 96, AABBCC, is sixty seconds: five slots exactly. So a time through starts on
// a slot, ends on one, and everybody who walks up hears the same bar at the same moment.   -- blu
export const SLOT = 12, GENESIS = 1606824023, SLOTS = 5, PASS = SLOT * SLOTS;
export const now = () => (performance.timeOrigin + performance.now()) / 1000;
export const passAt = (t) => Math.floor((t - GENESIS) / PASS);
export const passStart = (p) => GENESIS + p * PASS;

const DOORS = ['https://ethereum-rpc.publicnode.com', 'https://eth.drpc.org'];
async function ask(method, params) {
  for (const door of DOORS) {
    try {
      const r = await fetch(door, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(5000) });
      const { result } = await r.json(); if (result) return result;
    } catch { /* try the next door */ }
  }
  return null;
}
const read = (b) => b && { number: parseInt(b.number, 16), time: parseInt(b.timestamp, 16), hash: b.hash };
export const newest = async () => read(await ask('eth_getBlockByNumber', ['latest', false]));
const numbered = async (n) => read(await ask('eth_getBlockByNumber', ['0x' + n.toString(16), false]));

// The block that calls a time through: the newest one that was already a slot old when it started, so everybody
// has had time to hear of it. Nobody knows how the next time through goes until its block lands, us included.
// No answer from the chain, and the slot's own number calls it instead: still the same for everyone.
const calls = new Map();
export function caller(p) {
  if (!calls.has(p)) calls.set(p, (async () => {
    const by = passStart(p) - SLOT;
    let b = await newest();
    // a newest block older than that means the slot went empty, or this door hasn't heard yet: wait and see which
    for (let i = 0; i < 9 && b && b.time < by; i++) { await new Promise((r) => setTimeout(r, 2000)); b = await newest(); }
    if (!b || b.time <= by) return b;
    for (let i = 0; i < 12 && b && b.time > by; i++) b = await numbered(b.number - Math.max(1, Math.floor((b.time - by) / SLOT)));
    for (let i = 0; i < 12 && b; i++) { const after = await numbered(b.number + 1); if (after && after.time <= by) b = after; else break; }   // a slot nobody filled
    return b;
  })().catch(() => null).then((b) => { if (!b) calls.delete(p); return b; }));
  return calls.get(p);
}
export const seedOf = (p, block) => (block ? block.hash : `slot ${p * SLOTS}`);
