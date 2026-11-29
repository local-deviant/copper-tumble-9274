# TUMBLEWORKS — Bengkel Fisika Runtuh

![bounty](https://img.shields.io/badge/make.fun-best--physics--sandbox--game--20261129--0300-blue)
![prize](https://img.shields.io/badge/prize-%24100-green)
![license](https://img.shields.io/badge/license-MIT-yellow)

Game sandbox fisika 2D orisinal (canvas, tanpa library) untuk bounty
[best-physics-sandbox-game-20261129-0300](https://make.fun/competitions/best-physics-sandbox-game-20261129-0300)
di make.fun. Bangun jembatan, menara, dan mesin dari balok, roda, pegas,
dan bom — lalu uji sampai runtuh.

## Main

- **Bebas** — kotak pasir terbuka: 12 perkakas, spawn balok, roda, pegas,
  balon, boneka ragdoll, dan bom.
- **Jembatan** — bentangkan jembatan supaya gerobak sampai ke FINISH.
- **Menara** — bangun menara setinggi mungkin, lalu tahan gempa.
- **Bongkar** — ledakkan struktur sampai peti target jatuh ke lubang.

Mesin fisika verlet 2D ditulis dari nol (`game/src/physics.js`): titik,
constraint, tumbukan, beban patah, dan gempa. Suara synth WebAudio,
screenshot per adegan lewat `?shot=cover|tower|blast|free`.

## Jalankan

```sh
node serve.ts        # sajikan game di http://localhost:8080
node test-engine.mjs # uji mesin fisika (11/11 PASS)
```

Atau langsung: `node main.ts` menghasilkan `out/dossier.json` (deliverable
bounty) beserta salinan game dan screenshot.

## Struktur

- `main.ts` — entrypoint: membangun `out/dossier.json`
- `serve.ts` — server lokal untuk main
- `game/` — game: `index.html`, `style.css`, `src/*.js`
- `game/src/physics.js` — mesin fisika verlet
- `game/src/challenges.js` — 3 tantangan + mode Bebas
- `screenshots/` — 4 adegan (cover, tower, blast, free)
- `test-engine.mjs` — suite uji mesin

## Lisensi

MIT — lihat `LICENSE`.
