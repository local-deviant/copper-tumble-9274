// TUMBLEWORKS — parts.js
// Pabrik benda: setiap spawn membangun titik + constraint dari nol.
// Balok = 2 titik ujung + constraint; kotak = 4 titik + rangka + diagonal;
// roda = pusat + 8 titik pelek + jari-jari; boneka = rangkaian sendi.

import { MATERIALS } from './config.js';
import { makePoint, makeConstraint, addBody } from './physics.js';

// Ambang patah (EMA): kayu patah duluan, baja kuat, batu rapuh di bawah beban.
// breakLoad = EMA puncak regangan; carryLoad = EMA puncak overlap tumbukan.
const BREAK_LOAD = { wood: 0.05, steel: 0.12, stone: 0.025 };
const CARRY_LOAD = { wood: 1.0, steel: 2.5, stone: 0.6 };

function pushPoint(engine, x, y, invMass, radius) {
  engine.points.push(makePoint(x, y, invMass, radius));
  return engine.points.length - 1;
}

// opts: collide=false untuk segmen interior (bukan permukaan, jadi tidak
// menabrak titik lain); carry=false bila constraint ini bukan balok penopang
// (hanya balok yang "memikul" beban lewat overlap tumbukan — as roda, jari-jari,
// dan rangka kotak/bak akan salah patah bila ikut menghitung carried).
function pushConstraint(engine, a, b, type, breakAt, material, opts = {}) {
  const { collide = true, carry = true, breakLoad: breakLoadOverride = null } = opts;
  const breakLoad = breakLoadOverride ?? (type === 'rod' ? (BREAK_LOAD[material] || 0) : 0);
  const carryLoad = carry && type === 'rod' ? (CARRY_LOAD[material] || 0) : 0;
  const pa = engine.points[a];
  const pb = engine.points[b];
  const rest = Math.hypot(pb.x - pa.x, pb.y - pa.y) || 1;
  const c = makeConstraint(a, b, rest, type, breakAt, material, breakLoad);
  c.carryLoad = carryLoad;
  c.collide = collide;
  engine.constraints.push(c);
  return engine.constraints.length - 1;
}

// Jangkar: ujung yang bertumpu di lantai statis dijepit ke permukaan dan
// tidak bisa bergeser (abutment jembatan). Tanpa ini, berat truss menyeret
// ujung deck ke arah jurang, balok meregang 12–25% lalu putus sendiri saat
// spawn. Ujung di atas jurang (tanpa lantai) tetap bebas. Balok yang
// dihapus (Hapus) ikut terhapus beserta jangkarnya.
function anchorIfOnFloor(engine, pIdx) {
  const p = engine.points[pIdx];
  for (const s of engine.statics) {
    if (s.y1 !== s.y2) continue; // hanya lantai horizontal
    const top = Math.min(s.y1, s.y2) - s.thick / 2;
    const minX = Math.min(s.x1, s.x2) - s.thick / 2;
    const maxX = Math.max(s.x1, s.x2) + s.thick / 2;
    if (p.x >= minX && p.x <= maxX && p.y + p.r >= top - 4 && p.y <= top + s.thick) {
      p.y = top - p.r; p.py = p.y;
      p.savedInv = p.invMass;
      p.invMass = 0;
      p.pinned = true;
      p.anchored = true;
      return true;
    }
  }
  return false;
}

// Titik sendi bersama: bila ujung balok jatuh tepat di atas ujung balok/pegas
// lain (≤2,5 px), pakai titik yang sama — bukan titik baru + las. Las (rod)
// terlalu lunak menahan sendi berbeban: titik-titiknya meregang belasan px,
// lalu menekan segmen tetangga dan balok "patah karena beban" padahal utuh.
// Sendi bersama = rangka kaku yang sesungguhnya.
function findJointPoint(engine, x, y) {
  for (let i = 0; i < engine.points.length; i++) {
    const p = engine.points[i];
    if (!p || p.x < -1000) continue; // titik mati
    if (Math.hypot(p.x - x, p.y - y) > 2.5) continue;
    const b = engine.bodies.find((bb) => bb.id === p.body);
    if (b && (b.kind === 'beam' || b.kind === 'spring')) return i;
  }
  return -1;
}

// Balok lurus antara dua titik (ujung dijepit saat dibuat, lalu dilepas).
export function spawnBeam(engine, x1, y1, x2, y2, materialKey) {
  const mat = MATERIALS[materialKey] || MATERIALS.wood;
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < 18) return null;
  const inv = 1 / (mat.density * len * 0.05);
  // Ujung yang berimpit dengan sendi balok lain memakai titik yang sama.
  const ja = findJointPoint(engine, x1, y1);
  const a = ja >= 0 ? ja : pushPoint(engine, x1, y1, inv, 5);
  const jb = findJointPoint(engine, x2, y2);
  const b = jb >= 0 ? jb : pushPoint(engine, x2, y2, inv, 5);
  if (a === b) return null; // kedua ujung di titik yang sama: bukan balok
  const c = pushConstraint(engine, a, b, 'rod', mat.breakStrain, materialKey);
  // Sambungan ujung: jepit ke titik benda lain yang bersentuhan.
  weldNearby(engine, a, x1, y1);
  weldNearby(engine, b, x2, y2);
  // Jangkar ke lantai (bila bertumpu) — dilakukan setelah las supaya
  // las tetap bisa menemukan titik tetangga di posisi spawn.
  anchorIfOnFloor(engine, a);
  anchorIfOnFloor(engine, b);
  return addBody(engine, 'beam', [a, b], [c], materialKey, `${mat.label} beam`);
}

// Kotak padat: rangka persegi + dua diagonal supaya tidak melipat.
export function spawnBox(engine, cx, cy, size, materialKey) {
  const mat = MATERIALS[materialKey] || MATERIALS.stone;
  const h = size / 2;
  const inv = 1 / (mat.density * size * size * 0.002);
  const pts = [
    pushPoint(engine, cx - h, cy - h, inv, 4),
    pushPoint(engine, cx + h, cy - h, inv, 4),
    pushPoint(engine, cx + h, cy + h, inv, 4),
    pushPoint(engine, cx - h, cy + h, inv, 4),
  ];
  const cons = [];
  const link = (i, j) => cons.push(pushConstraint(engine, pts[i], pts[j], 'rod', mat.breakStrain, materialKey, { carry: false }));
  link(0, 1); link(1, 2); link(2, 3); link(3, 0);
  cons.push(pushConstraint(engine, pts[0], pts[2], 'rod', mat.breakStrain, materialKey, { collide: false, carry: false }));
  cons.push(pushConstraint(engine, pts[1], pts[3], 'rod', mat.breakStrain, materialKey, { collide: false, carry: false }));
  return addBody(engine, 'box', pts, cons, materialKey, `${mat.label} box`);
}

// Bola: satu titik bermassa dengan radius tumbukan.
export function spawnBall(engine, x, y, radius, bouncy) {
  const inv = 1 / (radius * radius * 0.004);
  const p = pushPoint(engine, x, y, inv, radius);
  const body = addBody(engine, 'ball', [p], [], bouncy ? 'rubber' : 'iron', bouncy ? 'Bola karet' : 'Bola besi');
  body.radius = radius;
  body.bouncy = !!bouncy;
  return body;
}

// Roda: pusat + pelek 8 titik + jari-jari; menggelinding alami.
// Massa dibuat sebanding dengan bak gerobak supaya as tidak merobek roda
// saat mendarat; jari-jari lentur (breakAt besar) supaya tahan benturan.
// Roda TIDAK bisa pecah karena beban/regangan (breakAt 0): roda harus
// tahan menopang berat sendiri + bak — kalau tidak, roda gepeng lalu
// pecah sendiri saat diam. Bom tetap menghancurkannya (explode() mematikan
// constraint langsung, tanpa peduli breakAt).
export function spawnWheel(engine, x, y, radius) {
  const invC = 1 / (radius * 0.15);
  const invR = 1 / (radius * 0.08);
  const center = pushPoint(engine, x, y, invC, radius * 0.35);
  const rim = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    rim.push(pushPoint(engine, x + Math.cos(a) * radius, y + Math.sin(a) * radius, invR, 4));
  }
  const cons = [];
  for (let i = 0; i < 8; i++) {
    // Jari-jari interior: tidak menabrak, tidak memikul beban tumbukan.
    cons.push(pushConstraint(engine, center, rim[i], 'rod', 0, 'steel', { collide: false, carry: false, breakLoad: 0 }));
    // Pelek = permukaan roda: menabrak, tapi patah hanya karena regangan.
    cons.push(pushConstraint(engine, rim[i], rim[(i + 1) % 8], 'rod', 0, 'steel', { carry: false, breakLoad: 0 }));
  }
  const body = addBody(engine, 'wheel', [center, ...rim], cons, 'steel', 'Roda');
  body.radius = radius;
  body.center = center;
  return body;
}

// Rem parkir gerobak: jepit pusat roda (gerobak diam total selama pemain
// membangun jembatan — kalau tidak, roda merayap sendiri dan gerobak bisa
// jatuh ke jurang sebelum tombol JALANKAN ditekan). Dilepas saat tantangan
// dimulai (startChallengeTest). Simpan invMass asli supaya bisa dikembalikan.
export function pinCart(engine, cart) {
  if (!cart) return;
  for (const w of cart.wheels || []) {
    const c = engine.points[w.center];
    if (!c || c.pinned) continue;
    c.savedInv = c.invMass;
    c.invMass = 0;
    c.pinned = true;
  }
}

export function releaseCart(engine, cart) {
  if (!cart) return;
  for (const w of cart.wheels || []) {
    const c = engine.points[w.center];
    if (!c || !c.pinned) continue;
    c.invMass = c.savedInv ?? 1 / 6;
    c.pinned = false;
  }
}

// Tali: rantai titik-titik pendek, hanya menahan tarik.
export function spawnRope(engine, x1, y1, x2, y2) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < 24) return null;
  const n = Math.max(3, Math.round(len / 22));
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const pinned = i === 0; // ujung atas dijepit ke titik awal
    pts.push(pushPoint(engine, x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, pinned ? 0 : 1 / 8, 3));
  }
  const cons = [];
  for (let i = 0; i < n; i++) cons.push(pushConstraint(engine, pts[i], pts[i + 1], 'rope', 0.5, 'wood'));
  return addBody(engine, 'rope', pts, cons, 'wood', 'Tali');
}

// Pegas: seperti balok tapi lentur dan memantul.
export function spawnSpring(engine, x1, y1, x2, y2) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < 24) return null;
  const a = pushPoint(engine, x1, y1, 1 / 6, 5);
  const b = pushPoint(engine, x2, y2, 1 / 6, 5);
  const c = pushConstraint(engine, a, b, 'spring', 0.6, 'steel');
  weldNearby(engine, a, x1, y1);
  weldNearby(engine, b, x2, y2);
  return addBody(engine, 'spring', [a, b], [c], 'steel', 'Pegas');
}

// Balon: titik ringan dengan gaya angkat (ditangani di world.js).
export function spawnBalloon(engine, x, y) {
  const p = pushPoint(engine, x, y, 1, 16);
  const body = addBody(engine, 'balloon', [p], [], 'rubber', 'Balon');
  body.radius = 16;
  body.lift = -2600; // gaya angkat per detik^2 (negatif = ke atas)
  return body;
}

// Bom: bola hitam; meledak saat diklik kedua kali atau kena benturan keras.
export function spawnBomb(engine, x, y) {
  const p = pushPoint(engine, x, y, 0.5, 12);
  const body = addBody(engine, 'bomb', [p], [], 'iron', 'Bom');
  body.radius = 12;
  body.armed = true;
  return body;
}

// Boneka Tumble: kepala + badan + lengan + kaki, sendi lentur. Korban favorit.
export function spawnDummy(engine, x, y) {
  const inv = 1 / 6;
  const head = pushPoint(engine, x, y - 34, inv, 11);
  const chest = pushPoint(engine, x, y - 12, inv, 6);
  const hip = pushPoint(engine, x, y + 10, inv, 6);
  const handL = pushPoint(engine, x - 20, y - 8, inv, 5);
  const handR = pushPoint(engine, x + 20, y - 8, inv, 5);
  const footL = pushPoint(engine, x - 10, y + 30, inv, 5);
  const footR = pushPoint(engine, x + 10, y + 30, inv, 5);
  const pts = [head, chest, hip, handL, handR, footL, footR];
  const cons = [];
  const link = (i, j, type) => cons.push(pushConstraint(engine, pts[i], pts[j], type || 'rod', 0.45, 'wood', { carry: false }));
  link(0, 1); link(1, 2);
  link(1, 3); link(1, 4);
  link(2, 5); link(2, 6);
  link(3, 4, 'spring'); // lengan bisa merentang lucu
  return addBody(engine, 'dummy', pts, cons, 'wood', 'Boneka Tumble');
}

// Gerobak tantangan jembatan: bak + 2 roda, bisa didorong.
// Geometri dijaga supaya pelek tidak bersentuhan dengan tepi bawah bak
// (jarak pelek ke bak > 10 px) — kalau tidak, roda dan bak saling dorong
// dan as-nya putus saat mendarat.
export function spawnCart(engine, x, y) {
  // Roda tepat di bawah sudut bawah bak: as roda vertikal, jadi berat bak
  // menarik pusat roda lurus ke atas (tanpa torsi yang menggelindingkan roda).
  const wheelL = spawnWheel(engine, x - 34, y + 26, 11);
  const wheelR = spawnWheel(engine, x + 34, y + 26, 11);
  const inv = 0.2; // bak ringan supaya tidak merobek as roda saat mendarat
  const p1 = pushPoint(engine, x - 34, y - 16, inv, 4);
  const p2 = pushPoint(engine, x + 34, y - 16, inv, 4);
  const p3 = pushPoint(engine, x + 34, y + 4, inv, 4);
  const p4 = pushPoint(engine, x - 34, y + 4, inv, 4);
  const cons = [];
  const link = (i, j) => cons.push(pushConstraint(engine, [p1, p2, p3, p4][i], [p1, p2, p3, p4][j], 'rod', 0.25, 'wood', { carry: false }));
  link(0, 1); link(1, 2); link(2, 3); link(3, 0);
  cons.push(pushConstraint(engine, p1, p3, 'rod', 0.25, 'wood', { collide: false, carry: false }));
  // Sambung bak ke as roda (interior: tidak menabrak, tidak memikul).
  // As tidak bisa putus karena beban (bak bertumpu di sini) — bom tetap memutuskannya.
  // Tiap roda diikat ke DUA sudut bawah bak (segitiga): bila hanya satu titik,
  // bak menjadi pendulum terbalik (COM di atas as), jungkir, lalu meledak.
  cons.push(pushConstraint(engine, p4, wheelL.center, 'rod', 0, 'steel', { collide: false, carry: false, breakLoad: 0 }));
  cons.push(pushConstraint(engine, p3, wheelR.center, 'rod', 0, 'steel', { collide: false, carry: false, breakLoad: 0 }));
  cons.push(pushConstraint(engine, p3, wheelL.center, 'rod', 0, 'steel', { collide: false, carry: false, breakLoad: 0 }));
  cons.push(pushConstraint(engine, p4, wheelR.center, 'rod', 0, 'steel', { collide: false, carry: false, breakLoad: 0 }));
  const body = addBody(engine, 'cart', [p1, p2, p3, p4], cons, 'wood', 'Gerobak');
  body.wheels = [wheelL, wheelR];
  body.drive = 0; // 0 = diam, 1 = jalan ke kanan
  // Bak + roda = satu kesatuan: bagian gerobak tidak saling menabrak.
  for (const w of [wheelL, wheelR]) {
    for (const pi of w.points) { const p = engine.points[pi]; if (p) p.assembly = body.id; }
    for (const ci of w.constraints) { const c = engine.constraints[ci]; if (c) c.assembly = body.id; }
  }
  return body;
}

// Jepit titik baru ke titik benda lain yang sangat dekat (sambungan balok).
function weldNearby(engine, pointIdx, x, y) {
  for (let i = 0; i < engine.points.length; i++) {
    if (i === pointIdx) continue;
    const p = engine.points[i];
    if (p.pinned && p.x < -1000) continue;
    if (p.invMass === 0) continue;
    if (Math.hypot(p.x - x, p.y - y) < 14) {
      const pa = engine.points[pointIdx];
      const rest = Math.hypot(p.x - pa.x, p.y - pa.y) || 1;
      // Las (sambungan): mengikat dua titik yang bersentuhan — rest ~0, jadi
      // regangan relatifnya tidak bermakna (bisa meledak ke -10000 saat
      // kedua titik berimpit). Las tidak putus karena beban; yang putus
      // adalah baloknya. Bom tetap memutus las (explode() langsung).
      const c = makeConstraint(pointIdx, i, rest, 'rod', 0, 'wood', 0);
      engine.constraints.push(c);
      return;
    }
  }
}
