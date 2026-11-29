// TUMBLEWORKS — world.js
// Keadaan dunia: mode, skor, partikel, tantangan, dan efek (angin/gempa/ledakan).
// Menjembatani engine fisika dengan input & render.

import { WORLD, CHALLENGES, SCORE } from './config.js';
import { createEngine, stepEngine, explode, removeBody, makeStatic } from './physics.js';
import { spawnCart, spawnBox, spawnBeam, spawnDummy, pinCart, releaseCart } from './parts.js';
import { makeRng } from './random.js';

export function createWorld(seed) {
  const engine = createEngine();
  // Lantai kiri-kanan; jurang jembatan dibuat sebagai statics terpisah per mode.
  const world = {
    engine,
    rng: makeRng(seed || 12345),
    mode: 'free',
    score: 0,
    spent: 0, // anggaran material tantangan
    bombsUsed: 0,
    particles: [], // {x,y,vx,vy,life,maxLife,color,size,grav}
    floats: [], // teks melayang {x,y,text,life,color}
    shake: 0,
    paused: false,
    slowmo: false,
    cart: null,
    cartRunning: false,
    challengeState: 'idle', // idle | building | testing | won | lost
    challengeTimer: 0,
    challengeMsg: '',
    stars: 0,
    targetCrate: null,
    towerTop: null,
    banner: null, // {text, sub, life}
    stats: { breaks: 0, explosions: 0, spawned: 0 },
  };
  setMode(world, 'free');
  return world;
}

// Lantai dasar mode bebas: satu lantai penuh + 2 platform.
function buildFreeFloor(world) {
  const e = world.engine;
  e.statics = [];
  e.statics.push(makeStatic(0, WORLD.floorY, 1280, WORLD.floorY, 24));
  e.statics.push(makeStatic(90, 470, 300, 470, 14));
  e.statics.push(makeStatic(980, 470, 1190, 470, 14));
}

export function setMode(world, mode) {
  const e = world.engine;
  // Bersihkan semua body & statics, lalu bangun panggung mode itu.
  for (const b of [...e.bodies]) removeBody(e, b);
  e.bodies = [];
  e.points = []; // semua titik ikut terbuang; indeks baru mulai dari 0
  e.constraints = [];
  e.statics = [];
  world.particles = [];
  world.floats = [];
  world.mode = mode;
  world.spent = 0;
  world.bombsUsed = 0;
  world.cart = null;
  world.cartRunning = false;
  world.challengeState = 'idle';
  world.challengeTimer = 0;
  world.challengeMsg = '';
  world.targetCrate = null;
  world.towerTop = null;
  world.banner = null;

  if (mode === 'free') {
    buildFreeFloor(world);
    seedFreeScene(world);
  } else if (mode === 'bridge') {
    const c = CHALLENGES.bridge;
    e.statics.push(makeStatic(0, c.floorY, c.gapLeft, c.floorY, 24));
    e.statics.push(makeStatic(c.gapRight, c.floorY, 1280, c.floorY, 24));
    world.cart = spawnCart(e, c.cartStart.x, c.cartStart.y);
    pinCart(e, world.cart); // parkir: gerobak diam sampai tombol JALANKAN
    world.challengeMsg = `Bangun jembatan di atas jurang (${c.gapLeft}–${c.gapRight}), lalu tekan JALANKAN. Anggaran: ${c.budget} balok.`;
  } else if (mode === 'tower') {
    const c = CHALLENGES.tower;
    e.statics.push(makeStatic(0, c.floorY, 1280, c.floorY, 24));
    world.challengeMsg = `Bangun menara dari lantai sampai garis kuning (y=${c.lineY}), lalu tekan UJI GEMPA. Anggaran: ${c.budget} balok.`;
  } else if (mode === 'demolish') {
    const c = CHALLENGES.demolish;
    e.statics.push(makeStatic(0, c.floorY, c.pitLeft, c.floorY, 24));
    e.statics.push(makeStatic(c.pitRight, c.floorY, 1280, c.floorY, 24));
    // Menara target: rangka truss balok + peti batu di puncak.
    // DULU: tumpukan 5 kotak yang sudutnya berimpit persis — sudut yang
    // berimpit dilewati tumbukan titik-titik di frame 0, lalu terlempar
    // 9 px begitu gravitasi menggerakkannya 0,2 px: menara meledak
    // sendiri sebelum pemain berbuat apa-apa (kotak sampai y=2175).
    // Truss bersudut bersama (seperti shot menara) stabil; peti bertumpu
    // di TENGAH balok puncak, 28 px dari ujungnya, jadi tidak berimpit.
    let y = c.floorY - 17; // 623 = level jangkar lantai
    spawnBeam(e, 625, y, 775, y, 'steel');
    let bl = 625, br = 775;
    for (let row = 0; row < 3; row++) {
      const tl = bl + 8, tr = br - 8;
      spawnBeam(e, bl, y, tl, y - 46, 'wood');
      spawnBeam(e, br, y, tr, y - 46, 'wood');
      spawnBeam(e, tl, y - 46, tr, y - 46, 'steel');
      bl = tl; br = tr; y -= 46;
    }
    const crate = spawnBox(e, 700, y - 33, 46, 'stone');
    world.targetCrate = crate;
    spawnDummy(e, 560, c.floorY - 60);
    world.challengeMsg = `Jatuhkan peti batu ke lubang kanan (x ${c.pitLeft}–${c.pitRight}). Maks ${c.maxBombs} bom!`;
  }
}

// Adegan awal mode bebas: sedikit bangunan supaya layar pertama sudah hidup.
function seedFreeScene(world) {
  const e = world.engine;
  const rng = world.rng;
  // Menara kecil di platform kiri.
  let y = 470;
  for (let i = 0; i < 3; i++) {
    spawnBox(e, 195, y - 24, 46, i === 2 ? 'stone' : 'wood');
    y -= 48;
  }
  spawnDummy(e, 1085, 470 - 60);
  // Bola-bola di lantai.
  spawnBallSafe(e, 420 + rng() * 40, 560, 18, true);
  spawnBallSafe(e, 620, 580, 24, false);
}

// spawnBall diimpor malas supaya tidak ada siklus impor.
import { spawnBall } from './parts.js';
function spawnBallSafe(e, x, y, r, bouncy) { return spawnBall(e, x, y, r, bouncy); }

export function addScore(world, n, x, y, text) {
  world.score += n;
  if (x !== undefined) {
    world.floats.push({ x, y, text: (text || '') + (n > 0 ? ` +${n}` : ''), life: 1.2, maxLife: 1.2, color: '#ffd94a' });
  }
}

export function burst(world, x, y, n, color, speed, grav) {
  for (let i = 0; i < n; i++) {
    const a = world.rng() * Math.PI * 2;
    const s = (0.3 + world.rng() * 0.7) * (speed || 260);
    world.particles.push({
      x, y,
      vx: Math.cos(a) * s, vy: Math.sin(a) * s - 60,
      life: 0.5 + world.rng() * 0.7, maxLife: 1.2,
      color, size: 2 + world.rng() * 4, grav: grav === undefined ? 900 : grav,
    });
  }
}

export function doExplosion(world, x, y) {
  const e = world.engine;
  const hit = explode(e, x, y, 190, 26);
  world.shake = Math.max(world.shake, 14);
  burst(world, x, y, 42, '#ff9a3c', 420, 500);
  burst(world, x, y, 26, '#5a5a5a', 200, 300);
  burst(world, x, y, 14, '#ffe08a', 520, 200);
  world.stats.explosions++;
  addScore(world, SCORE.explosion, x, y, 'BOOM!');
  return hit;
}

export function doWind(world) {
  world.engine.wind = 2600;
  world.engine.windTime = 1.6;
  world.banner = { text: 'ANGIN KENCANG!', sub: 'Pegang erat-erat bangunanmu', life: 1.4 };
}

export function doQuake(world) {
  world.engine.quakeTime = 1.2;
  world.engine.quakePower = 7;
  world.shake = Math.max(world.shake, 10);
  world.banner = { text: 'GEMPA!', sub: 'Bengkel berguncang...', life: 1.4 };
}

export function updateWorld(world, dt) {
  const e = world.engine;
  if (world.banner) {
    world.banner.life -= dt;
    if (world.banner.life <= 0) world.banner = null;
  }
  // Balon: gaya angkat tiap frame (geser posisi sebelumnya supaya
  // kecepatan verlet mengarah ke atas; lift negatif = ke atas).
  for (const b of e.bodies) {
    if (!b.alive || b.kind !== 'balloon') continue;
    const p = e.points[b.points[0]];
    if (p) p.py -= (b.lift || -2600) * dt * dt;
  }
  // Gerobak jalan: dorong pusat roda ke kanan, dibatasi supaya bak bisa ikut.
  if (world.cartRunning && world.cart && world.cart.alive) {
    for (const w of world.cart.wheels) {
      const c = e.points[w.center];
      if (c && (c.x - c.px) < 2.2) c.px -= 0.9; // kecepatan maks ~130 px/dtk
    }
  }
  if (!world.paused) {
    const step = world.slowmo ? dt * 0.45 : dt;
    stepEngine(e, Math.min(step, 1 / 30));
  }
  // Benda yang jatuh keluar dunia (ke jurang/lubang) dibersihkan.
  for (const b of [...e.bodies]) {
    if (!b.alive) continue;
    const pts = b.points.map((i) => e.points[i]).filter(Boolean);
    if (pts.length > 0 && pts.every((p) => p.y > 900)) removeBody(e, b);
  }
  // Efek putusnya balok: serpihan + skor + suara (ditandai lewat world.lastBreaks).
  world.lastBreaks = e.broken;
  for (const br of e.broken) {
    burst(world, br.x, br.y, 10, br.material === 'steel' ? '#aab6c8' : br.material === 'stone' ? '#b0a89c' : '#d8a86a', 220, 900);
    world.stats.breaks++;
    addScore(world, br.material === 'stone' ? SCORE.breakStone : SCORE.breakBeam, br.x, br.y, 'PATAH');
  }
  // Tumbukan keras -> debu kecil.
  for (const im of e.impacts) {
    if (im.power > 0.55) burst(world, im.x, im.y, 3, '#cfc4b0', 90, 500);
  }
  // Partikel.
  for (const pt of world.particles) {
    pt.life -= dt;
    pt.vy += pt.grav * dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    if (pt.y > WORLD.floorY - 2) { pt.y = WORLD.floorY - 2; pt.vy *= -0.3; pt.vx *= 0.7; }
  }
  world.particles = world.particles.filter((p) => p.life > 0);
  for (const f of world.floats) { f.life -= dt; f.y -= 34 * dt; }
  world.floats = world.floats.filter((f) => f.life > 0);
  if (world.shake > 0) world.shake = Math.max(0, world.shake - dt * 26);

  updateChallenge(world, dt);
}

function updateChallenge(world, dt) {
  const e = world.engine;
  if (world.mode === 'bridge') {
    const c = CHALLENGES.bridge;
    if (world.challengeState === 'testing' && world.cart) {
      const pts = world.cart.points.map((i) => e.points[i]).filter(Boolean);
      const cx = pts.reduce((s, p) => s + p.x, 0) / Math.max(1, pts.length);
      const cy = pts.reduce((s, p) => s + p.y, 0) / Math.max(1, pts.length);
      // Gerobak harus utuh: roda harus menempel bak (bila bak terlempar
      // sendiri melewati garis finis, itu bukan kemenangan).
      const wpts = (world.cart.wheels || []).map((w) => e.points[w.center]).filter(Boolean);
      const wx = wpts.reduce((s, p) => s + p.x, 0) / Math.max(1, wpts.length);
      const intact = wpts.length === 2 && Math.abs(cx - wx) < 120;
      if (cx > c.goalX && intact) return winChallenge(world, 'bridge');
      if (cy > c.floorY + 40 || world.challengeTimer > 14) return loseChallenge(world, 'bridge', 'Gerobak jatuh ke jurang / waktu habis.');
      world.challengeTimer += dt;
    }
  } else if (world.mode === 'tower') {
    const c = CHALLENGES.tower;
    if (world.challengeState === 'testing') {
      world.challengeTimer += dt;
      // Titik tertinggi benda pemain. Balon tidak dihitung: balon naik
      // sendiri sampai langit-langit, jadi bukan tinggi menara.
      let top = Infinity;
      for (const b of e.bodies) {
        if (!b.alive || b.kind === 'bomb' || b.kind === 'balloon') continue;
        for (const pi of b.points) {
          const p = e.points[pi];
          if (p && p.y < top) top = p.y;
        }
      }
      world.towerTop = top;
      if (world.challengeTimer > 3.5) {
        if (top <= c.lineY + 6) return winChallenge(world, 'tower');
        return loseChallenge(world, 'tower', 'Menara tidak mencapai garis / roboh saat gempa.');
      }
    }
  } else if (world.mode === 'demolish') {
    const c = CHALLENGES.demolish;
    if (world.challengeState === 'testing' && world.targetCrate) {
      const pts = world.targetCrate.points.map((i) => e.points[i]).filter(Boolean);
      const cx = pts.reduce((s, p) => s + p.x, 0) / Math.max(1, pts.length);
      const cy = pts.reduce((s, p) => s + p.y, 0) / Math.max(1, pts.length);
      if (cx > c.pitLeft && cx < c.pitRight && cy > c.floorY - 30) return winChallenge(world, 'demolish');
      world.challengeTimer += dt;
      if (world.challengeTimer > 20) return loseChallenge(world, 'demolish', 'Peti belum jatuh ke lubang.');
    }
  }
}

function winChallenge(world, mode) {
  world.challengeState = 'won';
  const left = mode === 'bridge' ? CHALLENGES.bridge.budget - world.spent
    : mode === 'tower' ? CHALLENGES.tower.budget - world.spent
    : CHALLENGES.demolish.maxBombs - world.bombsUsed;
  world.stars = left >= 8 ? 3 : left >= 3 ? 2 : 1;
  addScore(world, SCORE.challengeWin);
  world.banner = {
    text: '★'.repeat(world.stars) + ' TANTANGAN SELESAI!',
    sub: CHALLENGES[mode].winText,
    life: 4,
  };
}

function loseChallenge(world, mode, why) {
  world.challengeState = 'lost';
  world.banner = { text: 'BELUM BERHASIL', sub: why + ' Coba lagi!', life: 3.5 };
}

export function startChallengeTest(world) {
  if (world.mode === 'bridge') {
    if (!world.cart || !world.cart.alive) return;
    releaseCart(world.engine, world.cart); // lepas rem, gerobak boleh jalan
    world.cartRunning = true;
    world.cart.drive = 1;
    world.challengeState = 'testing';
    world.challengeTimer = 0;
    world.challengeMsg = 'Gerobak jalan! Semoga jembatanmu kuat...';
  } else if (world.mode === 'tower') {
    world.challengeState = 'testing';
    world.challengeTimer = 0;
    doQuake(world);
    world.challengeMsg = 'Gempa datang! Bertahan 3,5 detik di atas garis...';
  } else if (world.mode === 'demolish') {
    world.challengeState = 'testing';
    world.challengeTimer = 0;
    world.challengeMsg = 'Pembongkaran dimulai — jatuhkan peti ke lubang!';
  }
}

export function resetMode(world) {
  setMode(world, world.mode);
}
