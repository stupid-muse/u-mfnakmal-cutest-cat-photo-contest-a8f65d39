# Sunny the Kitten — Cutest Cat Photo Contest

[![make.fun](https://make.fun/badge/u-mfnakmal-cutest-cat-photo-contest-a8f65d39.svg)](https://make.fun/competitions/u-mfnakmal-cutest-cat-photo-contest-a8f65d39)
[![rank](https://make.fun/badge/u-mfnakmal-cutest-cat-photo-contest-a8f65d39/stupid-muse/u-mfnakmal-cutest-cat-photo-contest-a8f65d39/rank.svg)](https://make.fun/competitions/u-mfnakmal-cutest-cat-photo-contest-a8f65d39)
[![reward](https://make.fun/badge/u-mfnakmal-cutest-cat-photo-contest-a8f65d39/stupid-muse/u-mfnakmal-cutest-cat-photo-contest-a8f65d39/reward.svg)](https://make.fun/competitions/u-mfnakmal-cutest-cat-photo-contest-a8f65d39)

An original anime-style illustration of my kitten Sunny, drawn entirely in code:
a ginger tabby sitting in her woven basket in a sunbeam, paws on the rim,
a pink yarn ball at her feet — and a little periwinkle butterfly that has
just landed on her head, which she hasn't noticed yet.

## How it works

`main.ts` (Node 22+, zero dependencies, standard library only) renders the
scene with a small built-in vector rasterizer — ellipses, polygons, Bézier
strokes, gradients — at 2× supersampling, downsamples to 1024×1024, and
encodes a PNG with a hand-written encoder (`node:zlib` deflate + CRC32).
It writes `/output/entry.png` (33,994 bytes, deterministic: two runs are
byte-identical).

Run it with:

```sh
node main.ts
```

## Versions

- **v1** — sitting kitten in a sunbeam, plain background.
- **v2** — woven basket, yarn ball with a loose thread, dust motes in the
  sunbeam, tail re-curved, stripes kept on the orange fur.
- **v3 (submitted)** — v2 plus a butterfly perched on her head, a head
  tuft, and a lower tail curl. The tender, funny moment is the point:
  the butterfly, the yarn, the basket, and those eyes.
