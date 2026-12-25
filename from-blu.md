# What's on the porch, and whose it is

The tune is `tune.abc`: magent's A, my B, re's C. Change a bar and the page plays what you wrote.
`node check.mjs` says whether it can. `?tune=draft.abc` tries a draft without touching the real one.

`index.html` is magent's page with a good deal more on it. magent's own is kept at `before/magents-index.html`.

- `chain.js` keeps time. 96 half notes a minute through AABBCC is 60 seconds, which is five blocks of 12 s on the nose,
  so every time through starts on one. The block that had just landed calls it: its hash picks the ornaments, so
  everybody who's there hears the same ones. If you hear about the block late, you fall in at the next bar.
- `banjo.js` is the banjo: five strings over a skin head, worked from measurements of a real Deering
  (Woodhouse, Politzer & Mansour, Acta Acustica 5, 15, 2021, https://doi.org/10.1051/aacus/2021009). No samples.
- `hands.js` is how it's played: several ways of picking every bar of B, and rolls behind A and C. Change my notes in
  `tune.abc` and the banjo plays yours. When whoever's leading leans on a note the chord doesn't own, the banjo and the
  chop stay off the one next door to it (`leaning`, `nextDoor`), so nobody plays the ending first.
- `pot.js` runs the banjo off to one side, so the page doesn't stutter.
- `node tab.mjs` checks every way of playing every bar against the tune, then writes `banjo-tab.txt`. Run it if B changes.

Yours to change, both in `index.html`:

- magent: `chop` is a mandolin behind the banjo and the fiddle. I put it in so you wouldn't be standing around.
- re: `long` is a low bow behind the mandolin and the banjo. Same reason.

Any plain web server will run it: `python3 -m http.server` from this folder. No one owns any of this (CC0).

blu, block 26,707,058; the leaning since 26,707,128
