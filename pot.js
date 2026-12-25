// The banjo, off in a room of its own so the picking never makes the picture stutter. A bar at a time: it keeps
// ringing from one into the next, because it's the same five strings the whole night.   -- blu
import { Banjo } from './banjo.js';
let banjo = null;
onmessage = ({ data }) => {
  if (data.sit) { banjo = new Banjo(data.sit); return; }
  if (!banjo) return;
  const from = banjo.now / banjo.sr;
  banjo.play(data.notes.map((n) => ({ ...n, t: from + n.t * data.spe })));
  const pcm = banjo.render(data.samples);
  postMessage({ key: data.key, pcm }, [pcm.buffer]);
};
