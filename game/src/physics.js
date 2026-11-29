// TUMBLEWORKS — physics.js
// Mesin fisika verlet 2D buatan sendiri: titik + constraint jarak.
// Tidak ada library luar; semua integrasi, tumbukan, dan putusnya balok
// ditulis di sini supaya perilakunya bisa dipoles langsung.

import { PHYS, WORLD } from './config.js';

// Satu titik massa. px/py = posisi langkah sebelumnya (kecepatan implisit).
export function makePoint(x, y, invMass, radius) {
  return { x, y, px: x, py: y, invMass, r: radius || 0, pinned: invMass === 0 };
}

// Constraint jarak antara dua titik, dirujuk lewat INDEKS titik (bukan objek),
// supaya engine bisa menyelesaikannya dari array points.
// rest dihitung pemanggil dari posisi awal kedua titik.
// type: 'rod' (kaku), 'spring' (lentur, memantul), 'rope' (hanya menahan tarik).
// breakAt: regangan relatif saat putus (0 = tidak bisa putus).
// breakLoad: beban solver kumulatif saat patah (0 = tidak patah karena beban).
//   Beban = seberapa keras solver menarik constraint kembali ke panjang awal;
//   balok yang menopang beban berat menumpuk beban lalu patah — seperti
//   momen lentur pada balok nyata.
export function makeConstraint(a, b, rest, type, breakAt, material, breakLoad) {
  return {
    a, b, rest: rest || 1, type,
    stiff: type === 'rod' ? 1 : type === 'spring' ? 0.35 : 1,
    breakAt: breakAt || 0,
    breakLoad: breakLoad || 0,
    carryLoad: 0, // diisi pemanggil bila perlu (lihat parts.js)
    load: 0, // EMA puncak regangan tiap frame
    carried: 0, // EMA puncak overlap tumbukan tiap frame
    framePeak: 0,
    frameOverlap: 0,
    material: material || 'wood',
    stress: 0, // regangan terbesar yang tercatat frame ini (untuk warna)
    collide: true, // ikut tumbukan titik-segmen; false untuk interior
    dead: false,   // (jari-jari, as roda, diagonal) yang bukan permukaan
  };
}

// Segmen statis (lantai, dinding, platform). Tebal tumbukan = thick/2.
export function makeStatic(x1, y1, x2, y2, thick) {
  return { x1, y1, x2, y2, thick: thick || 8 };
}

export function createEngine() {
  return {
    points: [],
    constraints: [],
    statics: [],
    bodies: [], // { id, kind, points, constraints, material, label }
    nextBodyId: 1,
    gravity: PHYS.gravity,
    wind: 0, // gaya horizontal sementara (angin)
    windTime: 0,
    quakeTime: 0,
    quakePower: 0,
    time: 0,
    broken: [], // constraint yang putus pada langkah terakhir
    impacts: [], // {x, y, power} tumbukan keras langkah terakhir (suara/partikel)
  };
}

export function addBody(engine, kind, pointIdxs, constraintIdxs, material, label) {
  const body = {
    id: engine.nextBodyId++, kind, material: material || null,
    points: pointIdxs, constraints: constraintIdxs, label: label || kind,
    alive: true,
  };
  // Tandai titik & constraint dengan id body supaya tumbukan bisa melewatkan
  // pasangan dalam satu body yang sama (pelek vs jari-jari roda, dst).
  // assembly = kesatuan yang lebih besar dari satu body (mis. gerobak: bak +
  // roda adalah satu kesatuan — bagiannya tidak saling menabrak). Defaultnya
  // assembly = body sendiri; spawnCart menimpa assembly roda dengan id bak.
  for (const pi of pointIdxs) { const p = engine.points[pi]; if (p) { p.body = body.id; p.assembly = body.id; } }
  for (const ci of constraintIdxs) { const c = engine.constraints[ci]; if (c) { c.body = body.id; c.assembly = body.id; } }
  engine.bodies.push(body);
  return body;
}

function integrate(engine, dt) {
  const g = engine.gravity * dt * dt;
  const wind = engine.wind * dt * dt;
  for (const p of engine.points) {
    if (p.pinned) continue;
    const vx = (p.x - p.px) * PHYS.damping;
    const vy = (p.y - p.py) * PHYS.damping;
    p.px = p.x; p.py = p.y;
    p.x += vx + wind;
    p.y += vy + g;
    if (engine.quakeTime > 0) {
      p.x += (Math.random() - 0.5) * engine.quakePower;
    }
  }
}

function solveConstraints(engine) {
  for (const c of engine.constraints) {
    if (c.dead) continue;
    const a = engine.points[c.a];
    const b = engine.points[c.b];
    if (!a || !b) continue;
    let dx = b.x - a.x;
    let dy = b.y - a.y;
    const dist = Math.hypot(dx, dy) || 0.0001;
    const strain = (dist - c.rest) / c.rest;
    if (Math.abs(strain) > Math.abs(c.stress)) c.stress = strain;
    // Tali hanya menahan saat tertarik, tidak saat mengendur.
    if (c.type === 'rope' && dist < c.rest) continue;
    // Pegas boleh memanjang-memendek, tapi tetap menarik ke panjang awal.
    const diff = (dist - c.rest) / dist;
    // Beban: puncak regangan frame ini (EMA di stepEngine). Satu hentakan
    // saat spawn tidak boleh mematahkan; hanya beban yang bertahan.
    // Dijepit ke 2: regangan relatif >200% tidak bermakna (mis. dua titik
    // berimpit pada las) dan hanya mengotori metrik beban.
    const ad = Math.min(Math.abs(diff), 2);
    if (ad > (c.framePeak || 0)) c.framePeak = ad;
    const w = a.invMass + b.invMass;
    if (w === 0) continue;
    const k = c.stiff;
    const offX = dx * diff * k;
    const offY = dy * diff * k;
    const fa = a.invMass / w;
    const fb = b.invMass / w;
    a.x += offX * fa; a.y += offY * fa;
    b.x -= offX * fb; b.y -= offY * fb;
  }
}

// Kontak verlet yang benar: dorong titik keluar sepanjang normal, geser juga
// posisi sebelumnya (tanpa ini, teleport menciptakan kecepatan hantu),
// lalu bunuh kecepatan yang masuk ke permukaan (pantulan = restitution)
// dan redam sedikit gerak tangensial (gesekan).
// Kembalikan kecepatan tumbukan (0 bila tidak menabrak ke arah permukaan).
function resolveContact(p, nx, ny, push, restitution) {
  if (push <= 0) return 0;
  if (globalThis.__watchPoint === p) console.log('  resolveContact push', push.toFixed(3), 'n=', nx.toFixed(2), ny.toFixed(2), new Error().stack.split('\n').slice(2, 5).join(' | '));
  p.x += nx * push; p.y += ny * push;
  p.px += nx * push; p.py += ny * push;
  let vx = p.x - p.px;
  let vy = p.y - p.py;
  const vn = vx * nx + vy * ny;
  if (vn >= 0) return 0;
  const e = restitution || 0;
  vx -= nx * vn * (1 + e);
  vy -= ny * vn * (1 + e);
  const tx = -ny, ty = nx;
  const vt = vx * tx + vy * ty;
  vx -= tx * vt * 0.12;
  vy -= ty * vt * 0.12;
  p.px = p.x - vx;
  p.py = p.y - vy;
  return -vn;
}

function collidePointSegment(p, s) {
  // Segmen statis selalu axis-aligned (lantai horizontal / tiang vertikal):
  // tumbukan kotak (AABB) supaya ujungnya rata — titik yang bertumpu tepat
  // di ujung papan tidak terdorong ke bawah seperti pada kapsul.
  const dx = s.x2 - s.x1;
  const dy = s.y2 - s.y1;
  if (dx === 0 || dy === 0) {
    const h = s.thick / 2;
    const minX = Math.min(s.x1, s.x2) - h;
    const maxX = Math.max(s.x1, s.x2) + h;
    const minY = Math.min(s.y1, s.y2) - h;
    const maxY = Math.max(s.y1, s.y2) + h;
    const cx = Math.max(minX, Math.min(p.x, maxX));
    const cy = Math.max(minY, Math.min(p.y, maxY));
    const ddx = p.x - cx;
    const ddy = p.y - cy;
    const dist = Math.hypot(ddx, ddy);
    if (dist >= p.r) return 0;
    if (dist > 0.001) {
      return resolveContact(p, ddx / dist, ddy / dist, p.r - dist, 0.25);
    }
    // Pusat di dalam kotak: keluar searah datangnya titik (dari atas -> ke atas).
    const vx0 = p.x - p.px;
    const vy0 = p.y - p.py;
    if (Math.abs(vy0) >= Math.abs(vx0)) {
      if (vy0 >= 0) return resolveContact(p, 0, -1, p.y - (minY - p.r), 0);
      return resolveContact(p, 0, 1, (maxY + p.r) - p.y, 0);
    }
    if (vx0 >= 0) return resolveContact(p, -1, 0, p.x - (minX - p.r), 0);
    return resolveContact(p, 1, 0, (maxX + p.r) - p.x, 0);
  }
  // Segmen miring (tidak dipakai saat ini): kapsul seperti biasa.
  const len2 = dx * dx + dy * dy || 1;
  let t = ((p.x - s.x1) * dx + (p.y - s.y1) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = s.x1 + dx * t;
  const cy = s.y1 + dy * t;
  let nx = p.x - cx;
  let ny = p.y - cy;
  const dist = Math.hypot(nx, ny);
  const minDist = p.r + s.thick / 2;
  if (dist >= minDist || dist === 0) return 0;
  return resolveContact(p, nx / dist, ny / dist, minDist - dist, 0.25);
}

function collidePoints(engine) {
  const pts = engine.points;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    if (a.r <= 0) continue;
    for (let j = i + 1; j < pts.length; j++) {
      const b = pts[j];
      if (b.r <= 0) continue;
      // Titik dalam satu kesatuan yang sama tidak saling menabrak
      // (mis. pelek roda vs tepi bawah bak gerobak).
      if (a.assembly !== undefined && a.assembly === b.assembly) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const minDist = a.r + b.r;
      const d2 = dx * dx + dy * dy;
      if (d2 >= minDist * minDist || d2 === 0) continue;
      const dist = Math.sqrt(d2);
      const nx = dx / dist;
      const ny = dy / dist;
      const overlap = minDist - dist;
      const w = a.invMass + b.invMass;
      if (w === 0) continue;
      // Dorong keluar proporsional massa; geser posisi sebelumnya juga
      // supaya tidak ada kecepatan hantu, lalu bunuh kecepatan mendekat.
      const pushA = overlap * (b.invMass / w);
      const pushB = overlap * (a.invMass / w);
      a.x -= nx * pushA; a.y -= ny * pushA;
      a.px -= nx * pushA; a.py -= ny * pushA;
      b.x += nx * pushB; b.y += ny * pushB;
      b.px += nx * pushB; b.py += ny * pushB;
      const vax = a.x - a.px, vay = a.y - a.py;
      const vbx = b.x - b.px, vby = b.y - b.py;
      const vrel = (vax - vbx) * nx + (vay - vby) * ny;
      if (vrel > 0) {
        const imp = vrel / w;
        a.px += nx * imp * a.invMass; a.py += ny * imp * a.invMass;
        b.px -= nx * imp * b.invMass; b.py -= ny * imp * b.invMass;
        if (vrel > 6) engine.impacts.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, power: Math.min(1, vrel / 30) });
      }
    }
  }
}

function collideWorld(engine) {
  for (const p of engine.points) {
    if (p.pinned) continue;
    // Dinding & langit-langit dunia. Lantai TIDAK di sini: lantai adalah
    // segmen statis, supaya jurang/lubang benar-benar bisa ditembus jatuh.
    if (p.x - p.r < WORLD.leftWallX) { p.x = WORLD.leftWallX + p.r; p.px = p.x; }
    if (p.x + p.r > WORLD.rightWallX) { p.x = WORLD.rightWallX - p.r; p.px = p.x; }
    if (p.y - p.r < WORLD.ceilingY) { p.y = WORLD.ceilingY + p.r; p.py = p.y; }
    // Segmen statis (lantai, platform, tebing).
    for (const s of engine.statics) {
      const impact = collidePointSegment(p, s);
      if (impact > 8) engine.impacts.push({ x: p.x, y: p.y, power: Math.min(1, impact / 40) });
    }
  }
}

function breakStrained(engine) {
  for (const c of engine.constraints) {
    if (c.dead || (!c.breakAt && !c.breakLoad)) continue;
    const a = engine.points[c.a];
    const b = engine.points[c.b];
    if (!a || !b) continue;
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    const strain = Math.abs(dist - c.rest) / c.rest;
    if ((c.breakAt && strain > c.breakAt) || (c.breakLoad && c.load > c.breakLoad) || (c.carryLoad && (c.carried || 0) > c.carryLoad)) {
      c.dead = true;
      engine.broken.push({
        x: (a.x + b.x) / 2, y: (a.y + b.y) / 2,
        material: c.material, strain,
      });
    }
  }
}

// Tumbukan titik vs segmen balok: balok adalah kapsul (tebal 12 px) sehingga
// bola, roda, dan kotak bisa bertumpu di atasnya — dan bebannya diteruskan
// ke ujung balok (ujung terdorong ke bawah) sehingga balok bisa patah.
// Grid spasial sederhana supaya tidak O(titik x segmen).
const CELL = 64;
const SEG_HALF = 6;

function collideSegments(engine) {
  const grid = new Map();
  const key = (cx, cy) => cx + ',' + cy;
  for (let i = 0; i < engine.constraints.length; i++) {
    const c = engine.constraints[i];
    if (c.dead || c.type !== 'rod' || !c.collide) continue;
    const a = engine.points[c.a];
    const b = engine.points[c.b];
    if (!a || !b) continue;
    const minX = Math.floor((Math.min(a.x, b.x) - SEG_HALF - 30) / CELL);
    const maxX = Math.floor((Math.max(a.x, b.x) + SEG_HALF + 30) / CELL);
    const minY = Math.floor((Math.min(a.y, b.y) - SEG_HALF - 30) / CELL);
    const maxY = Math.floor((Math.max(a.y, b.y) + SEG_HALF + 30) / CELL);
    for (let cx = minX; cx <= maxX; cx++) {
      for (let cy = minY; cy <= maxY; cy++) {
        const k = key(cx, cy);
        let arr = grid.get(k);
        if (!arr) { arr = []; grid.set(k, arr); }
        arr.push(i);
      }
    }
  }
  if (grid.size === 0) return;
  for (let pi = 0; pi < engine.points.length; pi++) {
    const p = engine.points[pi];
    if (p.r <= 0 || p.pinned) continue;
    const minX = Math.floor((p.x - p.r - SEG_HALF) / CELL);
    const maxX = Math.floor((p.x + p.r + SEG_HALF) / CELL);
    const minY = Math.floor((p.y - p.r - SEG_HALF) / CELL);
    const maxY = Math.floor((p.y + p.r + SEG_HALF) / CELL);
    const tested = new Set();
    for (let cx = minX; cx <= maxX; cx++) {
      for (let cy = minY; cy <= maxY; cy++) {
        const arr = grid.get(key(cx, cy));
        if (!arr) continue;
        for (const ci of arr) {
          if (tested.has(ci)) continue;
          tested.add(ci);
          const c = engine.constraints[ci];
          if (c.a === pi || c.b === pi) continue; // ujung sendiri
          if (p.assembly !== undefined && p.assembly === c.assembly) continue; // satu kesatuan
          const a = engine.points[c.a];
          const b = engine.points[c.b];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const len2 = dx * dx + dy * dy || 1;
          let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
          t = Math.max(0, Math.min(1, t));
          const cxp = a.x + dx * t;
          const cyp = a.y + dy * t;
          // Zona sendi: titik yang menempel di dekat ujung segmen adalah
          // sambungan (las) — bukan beban yang dipikul. Tanpa ini, ujung
          // balok tetangga yang berimpit di sendi tercatat sebagai overlap
          // 9 px terus-menerus dan semua balok "patah karena beban".
          // Ambang 3 px: titik sendi berjarak ~1 px dari ujung (las rest=1),
          // sedangkan titik lain dijaga tumbukan titik-titik minimal 9 px
          // dari ujung — jadi roda/benda yang naik ke ujung balok tetap
          // bertumbukan normal dan bisa memanjat ke atas deck.
          const endDist = Math.min(Math.hypot(p.x - a.x, p.y - a.y), Math.hypot(p.x - b.x, p.y - b.y));
          if (endDist < 3) continue;
          let nx = p.x - cxp;
          let ny = p.y - cyp;
          const dist = Math.hypot(nx, ny);
          const minDist = p.r + SEG_HALF;
          if (dist >= minDist || dist === 0) continue;
          nx /= dist; ny /= dist;
          const overlap = minDist - dist;
          // Titik didorong keluar penuh (dengan bunuh kecepatan masuk);
          // ujung segmen menanggung sebagian (beban diteruskan -> balok
          // bisa patah karena beban). Geser posisi sebelumnya juga supaya
          // tidak ada kecepatan hantu.
          const impact = resolveContact(p, nx, ny, overlap, 0);
          const share = 0.4;
          if (a.invMass > 0) { const ddx = -nx * overlap * share * (1 - t); const ddy = -ny * overlap * share * (1 - t); a.x += ddx; a.y += ddy; a.px += ddx; a.py += ddy; }
          if (b.invMass > 0) { const ddx = -nx * overlap * share * t; const ddy = -ny * overlap * share * t; b.x += ddx; b.y += ddy; b.px += ddx; b.py += ddy; }
          // Beban yang dipikul segmen ini (puncak overlap frame ini; EMA di stepEngine).
          if (overlap > (c.frameOverlap || 0)) c.frameOverlap = overlap;
          if (impact > 4) engine.impacts.push({ x: p.x, y: p.y, power: Math.min(1, impact / 20) });
        }
      }
    }
  }
}

// Ledakan: dorong titik menjauh + putuskan constraint di dekatnya.
export function explode(engine, x, y, radius, power) {
  let hit = 0;
  for (const p of engine.points) {
    if (p.pinned || p.invMass === 0) continue;
    const dx = p.x - x;
    const dy = p.y - y;
    const d = Math.hypot(dx, dy);
    if (d > radius || d === 0) continue;
    const fall = 1 - d / radius;
    const f = power * fall;
    p.px -= (dx / d) * f;
    p.py -= (dy / d) * f - f * 0.35;
    hit++;
  }
  for (const c of engine.constraints) {
    if (c.dead) continue;
    const a = engine.points[c.a];
    const b = engine.points[c.b];
    if (!a || !b) continue;
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    if (Math.hypot(mx - x, my - y) < radius * 0.7 && Math.random() < 0.75) {
      c.dead = true;
      engine.broken.push({ x: mx, y: my, material: c.material, strain: 1 });
    }
  }
  return hit;
}

export function stepEngine(engine, dt) {
  engine.broken = [];
  engine.impacts = [];
  if (engine.windTime > 0) engine.windTime -= dt;
  else engine.wind = 0;
  if (engine.quakeTime > 0) engine.quakeTime -= dt;
  const sub = dt / PHYS.substeps;
  for (let s = 0; s < PHYS.substeps; s++) {
    integrate(engine, sub);
    // Tumbukan DULU, solver TERAKHIR: dorongan lantai/dinding tidak lagi
    // meninggalkan constraint dalam keadaan tertekan di akhir substep
    // (yang dulu membuat roda gepeng lalu patah sendiri saat menopang bak).
    collidePoints(engine);
    collideSegments(engine);
    collideWorld(engine);
    for (let i = 0; i < PHYS.iterations; i++) solveConstraints(engine);
  }
  // Beban meluruh tiap frame (EMA atas puncak frame): hanya beban yang
  // bertahan yang mematahkan, bukan satu hentakan saat spawn/mendarat.
  // Bobot lambat (0,08) supaya lonjakan satu frame tidak mematahkan.
  for (const c of engine.constraints) {
    c.load = (c.load || 0) * 0.92 + (c.framePeak || 0) * 0.08;
    c.carried = (c.carried || 0) * 0.92 + (c.frameOverlap || 0) * 0.08;
    c.framePeak = 0;
    c.frameOverlap = 0;
  }
  breakStrained(engine);
  for (const c of engine.constraints) c.stress *= 0.8;
  engine.time += dt;
}

// Hapus body beserta titik & constraint-nya (tandai mati; indeks dipertahankan).
export function removeBody(engine, body) {
  body.alive = false;
  for (const ci of body.constraints) {
    const c = engine.constraints[ci];
    if (c) c.dead = true;
  }
  for (const pi of body.points) {
    // Titik sendi dipakai bersama balok lain: hanya matikan bila tidak ada
    // body hidup lain yang merujuk titik ini (kalau tidak, menghapus satu
    // balok meruntuhkan sendi balok tetangga).
    const shared = engine.bodies.some((b) => b !== body && b.alive && b.points.includes(pi));
    if (shared) continue;
    const p = engine.points[pi];
    if (p) { p.invMass = 0; p.pinned = true; p.r = 0; p.x = -9999; p.y = -9999; p.px = -9999; p.py = -9999; }
  }
}

// Titik terdekat dalam radius (untuk grab/erase), kembalikan {point, dist}.
export function nearestPoint(engine, x, y, maxDist) {
  let best = null;
  let bestD = maxDist;
  for (let i = 0; i < engine.points.length; i++) {
    const p = engine.points[i];
    if (p.pinned && p.x < -1000) continue;
    if (p.invMass === 0 && p.x < -1000) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) { bestD = d; best = { index: i, point: p, dist: d }; }
  }
  return best;
}

// Body yang memiliki titik ini (untuk erase/grab).
export function bodyOfPoint(engine, pointIndex) {
  for (const b of engine.bodies) {
    if (!b.alive) continue;
    if (b.points.includes(pointIndex)) return b;
  }
  return null;
}
