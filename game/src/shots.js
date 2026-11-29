// TUMBLEWORKS — shots.js
// Adegan panggung untuk screenshot: membangun adegan yang sama persis
// (seed tetap), menjalankan simulasi sejumlah frame, lalu membekukan.
// Dipakai lewat ?shot=<nama>&seed=<n>. Bukan sulap: ini kode game yang
// sama, hanya dipanggil dengan skrip, bukan dengan mouse.

import { setMode, doExplosion, burst } from './world.js';
import { spawnBeam, spawnBall, spawnWheel, spawnRope, spawnSpring, spawnBalloon, spawnBomb, spawnDummy, spawnCart, releaseCart } from './parts.js';
import { makeRng, range } from './random.js';

// Setiap adegan: { mode, build(world), steps, caption }.
export const SHOTS = {
  // Sampul: jembatan baja, gerobak di tengah jurang (sedang melaju).
  cover: {
    mode: 'bridge',
    steps: 80,
    build(world) {
      const e = world.engine;
      // Jembatan baja: deck 2 balok panjang + truss-V di bawah (menahan gerobak).
      // Deck di y=623 (tepat di atas lantai) supaya tidak terlempar saat spawn.
      spawnBeam(e, 520, 623, 640, 623, 'steel');
      spawnBeam(e, 640, 623, 760, 623, 'steel');
      spawnBeam(e, 520, 623, 640, 700, 'steel');
      spawnBeam(e, 760, 623, 640, 700, 'steel');
      spawnBeam(e, 640, 623, 640, 700, 'steel');
      // Gerobak bawaan setMode('bridge') DIPAKAI (bukan diganti): gerobak
      // kedua yang bertumpuk di x=500 saling dorong dengan yang pertama
      // di frame 0 — baknya robek dan titik-titiknya terlempar ke seluruh
      // layar, boneka ikut tercabik (lengan biru melintang). Gerobak ini
      // mulai di x=430 seperti tantangan aslinya: lepas rem, lalu jalan.
      releaseCart(e, world.cart);
      world.cartRunning = true;
      world.challengeState = 'testing';
      // Bola + boneka jatuh dari atas, tali menggantung. Bola TIDAK boleh
      // jatuh di atas jembatan: bebannya + gerobak mematahkan deck baja
      // (carried 2,86 > 2,5) — bola jatuh di lantai kiri/kanan saja.
      spawnBall(e, 300, 300, 18, true);
      spawnBall(e, 1000, 260, 22, false);
      // Tanpa boneka: gerobak yang melaju di garis finis melindas boneka
      // apa pun yang berdiri di lantai kanan (kakinya terlempar ke tepi
      // layar). Adegan sudah ramai: gerobak, bola, balon, roda, tali.
      spawnRope(e, 1080, 100, 1080, 240);
      spawnBalloon(e, 240, 420);
      spawnWheel(e, 350, 520, 24);
    },
  },
  // Menara tinggi kena gempa: debu, balok miring, garis kuning terlihat.
  // Truss bertumpuk + silang-X anti-geser di tiap baris: tanpa silang-X,
  // rangka melipat seperti jajaran genjang saat gempa — menara roboh
  // bahkan oleh gempa paling lembut. Alas di y=623 (level jangkar), bukan
  // 640: jangkar yang memindahkan ujung alas 17 px ke atas membuat
  // diagonal bawah terkompresi 35% sejak frame 0 (beban 0,044 dari 0,05).
  // Gempa shot 2/0,8 detik: gempa asli (7/1,2) merobohkan menara apa pun.
  tower: {
    mode: 'tower',
    steps: 150,
    build(world) {
      const e = world.engine;
      spawnBeam(e, 565, 623, 715, 623, 'steel');
      let bl = 565, br = 715, y = 623;
      for (let row = 0; row < 8; row++) {
        const mat = row % 3 === 2 ? 'stone' : 'wood';
        const tl = bl + 8, tr = br - 8;
        spawnBeam(e, bl, y, tl, y - 46, mat);
        spawnBeam(e, br, y, tr, y - 46, mat);
        spawnBeam(e, tl, y - 46, tr, y - 46, 'steel');
        spawnBeam(e, bl, y, tr, y - 46, 'steel');
        spawnBeam(e, br, y, tl, y - 46, 'steel');
        bl = tl; br = tr; y -= 46;
      }
      spawnBalloon(e, 420, 300);
      spawnBalloon(e, 860, 340);
      spawnDummy(e, 420, 580);
      spawnBall(e, 900, 300, 20, true);
      world.engine.quakeTime = 0.8;
      world.engine.quakePower = 2;
      world.shake = 6;
      world.challengeState = 'testing';
      world.challengeTimer = 1.2;
    },
  },
  // Ledakan pembongkaran: menara hancur, peti melayang, serpihan beterbangan.
  // Ditangkap 45 frame setelah ledakan: puing masih beterbangan, bukan
  // sudah mengendap jadi tumpukan kecil di pojok.
  blast: {
    mode: 'demolish',
    steps: 85,
    build(world) {
      const e = world.engine;
      // Menara target sudah dibangun oleh setMode('demolish'); tambah bom.
      spawnBomb(e, 660, 560);
      spawnBomb(e, 720, 500);
      spawnBall(e, 480, 300, 20, true);
      spawnWheel(e, 420, 540, 24);
      // Boneka kedua di lantai kiri (bukan jatuh dari atas, dan bukan di
      // x=560: setMode sudah menaruh satu boneka di sana).
      spawnDummy(e, 300, 580);
      spawnRope(e, 220, 100, 220, 260);
      spawnBalloon(e, 1010, 300);
      // Ledakkan satu bom di tengah menara setelah 40 frame (diatur main.js).
      world.pendingBlast = { at: 40, x: 700, y: 520 };
      world.challengeState = 'testing';
    },
  },
  // Mode bebas: kendaraan balon + roda, boneka, tali, dan bola — ramai.
  free: {
    mode: 'free',
    steps: 170,
    build(world) {
      const e = world.engine;
      const rng = makeRng(99);
      // Kendaraan: bak kayu + 2 roda + 2 balon pengangkat (roda menyentuh lantai).
      const cart = spawnCart(e, 620, 581);
      world.cart = cart;
      spawnBalloon(e, 560, 430);
      spawnBalloon(e, 680, 430);
      // Tanpa tali & balok baja: tali yang digantung tepat di titik balon
      // (560,430) putus di frame 0 (dua titik berimpit), dan balok baja
      // (980,470)-(1080,380) menimpa boneka bawaan di platform kanan.
      // Menara kecil + boneka + bola-bola. (Menara kecil di platform kiri
      // dan boneka di platform kanan SUDAH ada dari seedFreeScene — jangan
      // spawn lagi di posisi yang sama, dua benda berimpit meledak di frame 0.)
      spawnDummy(e, 760, 580);
      for (let i = 0; i < 4; i++) spawnBall(e, 380 + rng() * 320, 240 + rng() * 120, 14 + rng() * 12, i % 2 === 0);
      spawnWheel(e, 900, 540, 26);
      spawnSpring(e, 1020, 640, 1080, 520);
    },
  },
};

// Menyiapkan adegan: ganti mode, bangun, jalankan N langkah, bekukan.
export function stageShot(world, name, seed) {
  const shot = SHOTS[name];
  if (!shot) return null;
  setMode(world, shot.mode);
  world.rng = makeRng(seed || 1);
  shot.build(world);
  return shot;
}

// Dipanggil tiap frame saat mode screenshot aktif; kembalikan true bila selesai.
export function advanceShot(world, shot, frame) {
  if (world.pendingBlast && frame >= world.pendingBlast.at) {
    const b = world.pendingBlast;
    world.pendingBlast = null;
    doExplosion(world, b.x, b.y);
    burst(world, b.x, b.y, 30, '#ffd94a', 380, 400);
  }
  return frame >= shot.steps;
}
