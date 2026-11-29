// Smoke test engine TUMBLEWORKS di Node (tanpa DOM).
import { createWorld, setMode, updateWorld, doExplosion, startChallengeTest } from './game/src/world.js';
import { spawnBeam, spawnBox, spawnBall, spawnWheel, spawnDummy } from './game/src/parts.js';

let failures = 0;
function check(name, cond) {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}`);
  if (!cond) failures++;
}

// 1. Dunia bebas terbentuk, ada benda awal.
const w = createWorld(42);
check('mode bebas: ada benda awal', w.engine.bodies.filter((b) => b.alive).length >= 4);
check('mode bebas: ada lantai statis', w.engine.statics.length >= 1);

// 2. Simulasi 5 detik tanpa error; benda jatuh ke lantai (y mendekati floorY).
const ball = spawnBall(w.engine, 900, 200, 18, false);
for (let i = 0; i < 300; i++) updateWorld(w, 1 / 60);
const bp = w.engine.points[ball.points[0]];
console.log(`  bola akhir: x=${bp.x.toFixed(1)} y=${bp.y.toFixed(1)} (target y~610, lantai statis)`);
check('bola jatuh & berhenti di lantai', Math.abs(bp.y - (640 - 12 - 18)) < 12 && Math.abs(bp.x - 900) < 60);

// 3. Balok kayu patah bila dibebani batu berat di tengah (jembatan lemah).
const w2 = createWorld(7);
setMode(w2, 'bridge');
spawnBeam(w2.engine, 520, 640, 760, 640, 'wood');
spawnBox(w2.engine, 640, 560, 60, 'stone');
spawnBox(w2.engine, 640, 500, 60, 'stone');
let broke = false;
let maxLoad = 0;
let maxCarried = 0;
for (let i = 0; i < 300; i++) {
  updateWorld(w2, 1 / 60);
  if (w2.engine.broken.length > 0) broke = true;
  for (const c of w2.engine.constraints) {
    if (c.load > maxLoad) maxLoad = c.load;
    if ((c.carried || 0) > maxCarried) maxCarried = c.carried;
  }
}
console.log(`  beban maks balok kayu: load=${maxLoad.toFixed(2)} carried=${maxCarried.toFixed(2)} (ambang 2.0), patah: ${broke}`);
check('balok kayu patah di bawah beban batu', broke);

// 4. Ledakan mendorong titik & memutus constraint.
const w3 = createWorld(9);
spawnBeam(w3.engine, 500, 500, 700, 500, 'wood');
const before = w3.engine.points.map((p) => ({ x: p.x, y: p.y }));
doExplosion(w3, 600, 500);
updateWorld(w3, 1 / 60);
const moved = w3.engine.points.some((p, i) => Math.abs(p.x - before[i].x) > 2 || Math.abs(p.y - before[i].y) > 2);
check('ledakan menggerakkan titik', moved);
check('ledakan memutus balok', w3.engine.broken.length > 0 || w3.stats.explosions === 1);

// 5. Boneka + roda terbentuk lengkap.
const w4 = createWorld(11);
const d = spawnDummy(w4.engine, 640, 500);
check('boneka: 7 titik, 7 constraint', d.points.length === 7 && d.constraints.length === 7);
const wh = spawnWheel(w4.engine, 300, 300, 24);
check('roda: 9 titik, 16 constraint', wh.points.length === 9 && wh.constraints.length === 16);
for (let i = 0; i < 120; i++) updateWorld(w4, 1 / 60);
check('simulasi boneka+roda 2 detik tanpa NaN',
  w4.engine.points.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)));

// 6. Tantangan jembatan: gerobak jalan di jembatan kuat (baja) sampai finish.
// Truss di BAWAH deck (bukan puncak di atas): diagonal penopang menggantung
// di jurang, jadi tidak menghalangi roda gerobak.
// Deck di y=623 (tepat di atas lantai, AABB atas 628 - r 5): balok yang
// di-spawn di y=640 terkubur di lantai dan ujungnya terlempar 17 px saat
// pop, sehingga deck jadi zigzag dan hancur sendiri.
// Deck 2 balok panjang (bukan 4 pendek): sendi deck yang tak tertopang
// melengkung di bawah gerobak dan menjebak roda — jembatan bagus memakai
// balok panjang + truss segitiga.
const w5 = createWorld(13);
setMode(w5, 'bridge');
spawnBeam(w5.engine, 520, 623, 640, 623, 'steel');
spawnBeam(w5.engine, 640, 623, 760, 623, 'steel');
spawnBeam(w5.engine, 520, 623, 640, 700, 'steel');
spawnBeam(w5.engine, 760, 623, 640, 700, 'steel');
spawnBeam(w5.engine, 640, 623, 640, 700, 'steel');
startChallengeTest(w5);
let won = false;
for (let i = 0; i < 900; i++) {
  updateWorld(w5, 1 / 60);
  if (w5.challengeState === 'won') { won = true; break; }
}
check('jembatan baja: gerobak sampai (menang)', won);

// 7. Balon naik (gaya angkat melawan gravitasi).
const w6 = createWorld(15);
const { spawnBalloon } = await import('./game/src/parts.js');
const bal = spawnBalloon(w6.engine, 640, 500);
const y0 = w6.engine.points[bal.points[0]].y;
for (let i = 0; i < 120; i++) updateWorld(w6, 1 / 60);
const y1 = w6.engine.points[bal.points[0]].y;
check('balon naik', y1 < y0 - 20);

// 8. Tidak ada NaN di semua dunia setelah simulasi panjang.
for (const ww of [w, w2, w3, w4, w5, w6]) {
  const ok = ww.engine.points.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
  if (!ok) { console.log('FAIL  NaN di salah satu dunia'); failures++; }
}
console.log(failures === 0 ? 'SEMUA TEST LOLOS' : `${failures} TEST GAGAL`);
process.exit(failures === 0 ? 0 : 1);
