// TUMBLEWORKS — render.js
// Menggambar dunia di canvas 2D: latar bengkel, material bertekstur,
// partikel, toolbar, HUD, dan banner. Semua gambar prosedural — tanpa aset.

import { VIEW, WORLD, MATERIALS, TOOLS, ACTIONS, MODES, CHALLENGES } from './config.js';

// Geometri toolbar (dipakai juga oleh input.js untuk hit-test).
export const TOOLBAR = { x: 0, y: 0, w: VIEW.width, h: 64 };
export const MODEBAR = { x: 0, y: 64, w: VIEW.width, h: 34 };
export const BOTTOMBAR = { x: 0, y: 688, w: VIEW.width, h: 32 };

export function toolButtonRect(i) {
  // Tombol mulai setelah logo (logo menempati x 0–190); 12 tombol muat sebelum aksi.
  return { x: 198 + i * 58, y: 8, w: 52, h: 48 };
}
export function actionButtonRect(i) {
  return { x: VIEW.width - 8 - (ACTIONS.length - i) * 92, y: 8, w: 84, h: 48 };
}
export function modeButtonRect(i) {
  return { x: 8 + i * 118, y: 68, w: 110, h: 26 };
}
export function runButtonRect() {
  return { x: VIEW.width - 218, y: 68, w: 200, h: 26 };
}

const TOOL_ICONS = {
  grab: '✋', beam: '▬', steel: '▬', stone: '▬',
  ball: '●', wheel: '◉', rope: '〰', spring: '∿',
  balloon: '🎈', bomb: '💣', dummy: '🧸', erase: '⌫',
};

export function drawWorld(ctx, world, ui) {
  ctx.save();
  if (world.shake > 0.5) {
    ctx.translate((Math.random() - 0.5) * world.shake, (Math.random() - 0.5) * world.shake);
  }
  drawBackground(ctx, world);
  drawStatics(ctx, world);
  drawChallengeMarks(ctx, world);
  drawConstraints(ctx, world);
  drawBodies(ctx, world);
  drawParticles(ctx, world);
  drawFloats(ctx, world);
  ctx.restore();
  drawToolbar(ctx, world, ui);
  drawModebar(ctx, world, ui);
  drawBottombar(ctx, world, ui);
  drawBanner(ctx, world);
  drawTitleCard(ctx, world, ui);
}

function drawBackground(ctx, world) {
  // Dinding bengkel: gradasi hangat + papan pegboard + jendela.
  const g = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  g.addColorStop(0, '#2b3a55');
  g.addColorStop(0.55, '#3d4f6e');
  g.addColorStop(1, '#54452f');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  // Jendela bundar dengan cahaya sore.
  ctx.save();
  ctx.beginPath();
  ctx.arc(150, 150, 74, 0, Math.PI * 2);
  ctx.clip();
  const wg = ctx.createLinearGradient(90, 80, 210, 220);
  wg.addColorStop(0, '#ffd98a');
  wg.addColorStop(1, '#ff9a5c');
  ctx.fillStyle = wg;
  ctx.fillRect(70, 70, 160, 160);
  ctx.fillStyle = '#fff3c9';
  ctx.beginPath(); ctx.arc(120, 120, 26, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#2b3a55'; ctx.lineWidth = 8;
  ctx.beginPath(); ctx.moveTo(150, 76); ctx.lineTo(150, 224); ctx.moveTo(76, 150); ctx.lineTo(224, 150); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = '#1d2739'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(150, 150, 74, 0, Math.PI * 2); ctx.stroke();

  // Rak perkakas di kanan atas.
  ctx.fillStyle = '#241d16';
  ctx.fillRect(1010, 120, 220, 10);
  ctx.fillRect(1010, 190, 220, 10);
  const tools = ['🔨', '🔧', '🪛', '🪚', '⚙️'];
  ctx.font = '26px sans-serif';
  ctx.textAlign = 'center';
  tools.forEach((t, i) => ctx.fillText(t, 1035 + i * 42, 148));
  ctx.font = '22px sans-serif';
  ctx.fillText('📦', 1040, 214);
  ctx.fillText('🧰', 1090, 214);
  ctx.fillText('🎨', 1140, 214);

  // Lantai papan kayu.
  ctx.fillStyle = '#6b4a26';
  ctx.fillRect(0, WORLD.floorY, VIEW.width, VIEW.height - WORLD.floorY);
  ctx.fillStyle = '#7d5730';
  for (let x = 0; x < VIEW.width; x += 96) ctx.fillRect(x, WORLD.floorY, 92, 10);
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 2;
  for (let x = 48; x < VIEW.width; x += 96) {
    ctx.beginPath(); ctx.moveTo(x, WORLD.floorY + 10); ctx.lineTo(x, VIEW.height); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fillRect(0, WORLD.floorY, VIEW.width, 4);
}

function drawStatics(ctx, world) {
  for (const s of world.engine.statics) {
    const dx = s.x2 - s.x1;
    const dy = s.y2 - s.y1;
    const len = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);
    ctx.save();
    ctx.translate(s.x1, s.y1);
    ctx.rotate(ang);
    ctx.fillStyle = '#8a6a3f';
    ctx.fillRect(0, -s.thick / 2, len, s.thick);
    ctx.fillStyle = '#a8824f';
    ctx.fillRect(0, -s.thick / 2, len, 4);
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    ctx.lineWidth = 1;
    for (let x = 12; x < len; x += 34) {
      ctx.beginPath(); ctx.moveTo(x, -s.thick / 2 + 2); ctx.lineTo(x + 8, s.thick / 2 - 2); ctx.stroke();
    }
    ctx.restore();
  }
}

function drawChallengeMarks(ctx, world) {
  const e = world.engine;
  if (world.mode === 'bridge') {
    const c = CHALLENGES.bridge;
    // Jurang: kegelapan + panah tujuan.
    ctx.fillStyle = '#120d08';
    ctx.fillRect(c.gapLeft, c.floorY, c.gapRight - c.gapLeft, VIEW.height - c.floorY);
    ctx.fillStyle = '#ffd94a';
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('▼ JURANG ▼', (c.gapLeft + c.gapRight) / 2, c.floorY + 26);
    // Bendera tujuan.
    ctx.strokeStyle = '#e8e8e8'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(c.goalX + 40, c.floorY - 66); ctx.lineTo(c.goalX + 40, c.floorY); ctx.stroke();
    ctx.fillStyle = '#37c978';
    ctx.beginPath(); ctx.moveTo(c.goalX + 40, c.floorY - 66); ctx.lineTo(c.goalX + 78, c.floorY - 54); ctx.lineTo(c.goalX + 40, c.floorY - 42); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#d8ffd8';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('FINISH', c.goalX + 58, c.floorY - 74);
  } else if (world.mode === 'tower') {
    const c = CHALLENGES.tower;
    ctx.strokeStyle = '#ffd94a';
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 8]);
    ctx.beginPath(); ctx.moveTo(60, c.lineY); ctx.lineTo(VIEW.width - 60, c.lineY); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ffd94a';
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('▲ GARIS MENARA — bangun sampai sini!', 70, c.lineY - 10);
    if (world.towerTop !== null && world.towerTop !== Infinity) {
      ctx.fillStyle = '#9fe8ff';
      ctx.font = '13px sans-serif';
      ctx.fillText(`Puncak menara: ${Math.round(world.towerTop)} px`, 70, c.lineY + 22);
    }
  } else if (world.mode === 'demolish') {
    const c = CHALLENGES.demolish;
    ctx.fillStyle = '#120d08';
    ctx.fillRect(c.pitLeft, c.floorY, c.pitRight - c.pitLeft, VIEW.height - c.floorY);
    ctx.fillStyle = '#ff7a6b';
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('▼ LUBANG TARGET ▼', (c.pitLeft + c.pitRight) / 2, c.floorY + 26);
    if (world.targetCrate) {
      const pts = world.targetCrate.points.map((i) => e.points[i]).filter(Boolean);
      if (pts.length) {
        const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
        const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
        ctx.strokeStyle = '#ff7a6b';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(cx, cy, 44, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#ff7a6b';
        ctx.font = 'bold 13px sans-serif';
        // Label dijepit ke dalam layar: peti yang terlempar ke tepi kanan
        // membuat teksnya terpotong di luar canvas.
        const lx = Math.max(60, Math.min(VIEW.width - 60, cx));
        ctx.fillText('PETI TARGET', lx, cy - 52);
      }
    }
  }
}

function drawConstraints(ctx, world) {
  const e = world.engine;
  for (const c of e.constraints) {
    if (c.dead) continue;
    const a = e.points[c.a];
    const b = e.points[c.b];
    if (!a || !b) continue;
    if (c.type === 'rope') {
      ctx.strokeStyle = '#8a6a3f';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    } else if (c.type === 'spring') {
      drawSpring(ctx, a, b);
    } else {
      // Balok: persegi panjang bertekstur sesuai material.
      const mat = MATERIALS[c.material] || MATERIALS.wood;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const ang = Math.atan2(dy, dx);
      const thick = c.material === 'stone' ? 15 : 11;
      const strain = Math.abs(c.stress);
      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.rotate(ang);
      // Warna memerah saat tegang (peringatan sebelum patah).
      ctx.fillStyle = strain > 0.12 ? mixColor(mat.color, '#ff3b30', Math.min(1, (strain - 0.12) * 6)) : mat.color;
      ctx.fillRect(0, -thick / 2, len, thick);
      ctx.fillStyle = mat.light;
      ctx.fillRect(0, -thick / 2, len, 3);
      ctx.fillStyle = mat.dark;
      ctx.fillRect(0, thick / 2 - 3, len, 3);
      // Serat kayu / paku baja / bintik batu.
      ctx.strokeStyle = 'rgba(0,0,0,0.28)';
      ctx.lineWidth = 1;
      if (c.material === 'wood') {
        ctx.beginPath(); ctx.moveTo(6, -2); ctx.lineTo(len - 6, -2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(10, 3); ctx.lineTo(len - 10, 3); ctx.stroke();
      } else if (c.material === 'steel') {
        ctx.fillStyle = '#dfe6f2';
        for (let x = 10; x < len - 4; x += 26) {
          ctx.beginPath(); ctx.arc(x, 0, 2.2, 0, Math.PI * 2); ctx.fill();
        }
      } else {
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        for (let x = 12; x < len - 4; x += 22) {
          ctx.beginPath(); ctx.arc(x, (x % 44 === 12 ? -3 : 3), 2, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.restore();
    }
  }
}

function drawSpring(ctx, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const coils = Math.max(3, Math.round(len / 16));
  ctx.strokeStyle = '#c8d2e0';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  for (let i = 1; i < coils; i++) {
    const t = i / coils;
    const off = (i % 2 === 0 ? -8 : 8);
    ctx.lineTo(a.x + dx * t + nx * off, a.y + dy * t + ny * off);
  }
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
}

function drawBodies(ctx, world) {
  const e = world.engine;
  for (const body of e.bodies) {
    if (!body.alive) continue;
    if (body.kind === 'ball') {
      const p = e.points[body.points[0]];
      if (!p) continue;
      ctx.beginPath();
      ctx.arc(p.x, p.y, body.radius, 0, Math.PI * 2);
      ctx.fillStyle = body.bouncy ? '#ff5d73' : '#5a6b7d';
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(p.x - body.radius * 0.3, p.y - body.radius * 0.3, body.radius * 0.35, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fill();
    } else if (body.kind === 'wheel') {
      const c = e.points[body.center];
      if (!c) continue;
      ctx.beginPath();
      ctx.arc(c.x, c.y, body.radius, 0, Math.PI * 2);
      ctx.fillStyle = '#3a3f47';
      ctx.fill();
      ctx.strokeStyle = '#c8a24a';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(c.x, c.y, body.radius * 0.4, 0, Math.PI * 2);
      ctx.fillStyle = '#8a94a6';
      ctx.fill();
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + (world.engine.time * 0.4);
        ctx.strokeStyle = '#c8a24a';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(c.x, c.y);
        ctx.lineTo(c.x + Math.cos(a) * body.radius * 0.9, c.y + Math.sin(a) * body.radius * 0.9);
        ctx.stroke();
      }
    } else if (body.kind === 'balloon') {
      const p = e.points[body.points[0]];
      if (!p) continue;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y - 14, 17, 21, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#ff5d73';
      ctx.fill();
      ctx.strokeStyle = '#c22e44';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(p.x, p.y + 8);
      ctx.lineTo(p.x, p.y + 24);
      ctx.strokeStyle = '#e8e8e8';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(p.x - 6, p.y - 22, 5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.fill();
    } else if (body.kind === 'bomb') {
      const p = e.points[body.points[0]];
      if (!p) continue;
      ctx.beginPath();
      ctx.arc(p.x, p.y, body.radius, 0, Math.PI * 2);
      ctx.fillStyle = '#22242a';
      ctx.fill();
      ctx.strokeStyle = '#555';
      ctx.lineWidth = 2;
      ctx.stroke();
      // Sumbu menyala.
      const t = world.engine.time * 6;
      ctx.strokeStyle = '#c98f4e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - body.radius);
      ctx.quadraticCurveTo(p.x + 6, p.y - body.radius - 8, p.x + 10, p.y - body.radius - 6);
      ctx.stroke();
      ctx.fillStyle = Math.sin(t) > 0 ? '#ffd94a' : '#ff7a3c';
      ctx.beginPath();
      ctx.arc(p.x + 10, p.y - body.radius - 6, 3.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (body.kind === 'dummy') {
      drawDummy(ctx, e, body);
    } else if (body.kind === 'cart') {
      // Bak gerobak (titik-titiknya digambar sebagai poligon). Bila bak
      // sudah robek (titik-titiknya terlempar jauh), jangan gambar poligon
      // raksasa yang menutupi layar — rodanya (body terpisah) tetap ada.
      const pts = body.points.map((i) => e.points[i]).filter(Boolean);
      if (pts.length === 4) {
        const xs = pts.map((p) => p.x);
        const ys = pts.map((p) => p.y);
        if (Math.max(...xs) - Math.min(...xs) > 200 || Math.max(...ys) - Math.min(...ys) > 200) continue;
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < 4; i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.closePath();
        ctx.fillStyle = '#c98f4e';
        ctx.fill();
        ctx.strokeStyle = '#8a5a28';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#ffd94a';
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'center';
        const cx = pts.reduce((s, p) => s + p.x, 0) / 4;
        const cy = pts.reduce((s, p) => s + p.y, 0) / 4;
        ctx.fillText('★', cx, cy + 4);
      }
    }
    // Kotak: digambar lewat constraint-nya (rangka), tambah isi.
    // Bila kotak sudah pecah (titik-titiknya terlempar jauh), jangan isi
    // poligon raksasa yang menutupi layar.
    if (body.kind === 'box') {
      const pts = body.points.map((i) => e.points[i]).filter(Boolean);
      if (pts.length === 4) {
        const xs = pts.map((p) => p.x);
        const ys = pts.map((p) => p.y);
        if (Math.max(...xs) - Math.min(...xs) > 200 || Math.max(...ys) - Math.min(...ys) > 200) continue;
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < 4; i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.closePath();
        const mat = MATERIALS[body.material] || MATERIALS.stone;
        ctx.fillStyle = mat.color + '55';
        ctx.fill();
      }
    }
  }
}

function drawDummy(ctx, e, body) {
  const P = (i) => e.points[body.points[i]];
  const head = P(0), chest = P(1), hip = P(2);
  const handL = P(3), handR = P(4), footL = P(5), footR = P(6);
  if (!head || !chest || !hip) return;
  ctx.strokeStyle = '#3f6fb5';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  // Anggota badan yang sudah tercabik (titiknya terlempar >120 px) tidak
  // digambar: garis biru melintang layar bukan boneka, itu artefak.
  const limb = (a, b) => {
    if (!a || !b) return;
    if (Math.hypot(b.x - a.x, b.y - a.y) > 120) return;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  };
  limb(chest, handL); limb(chest, handR);
  limb(hip, footL); limb(hip, footR);
  ctx.strokeStyle = '#e2574c';
  ctx.lineWidth = 9;
  limb(chest, hip);
  // Kepala.
  ctx.beginPath();
  ctx.arc(head.x, head.y, 11, 0, Math.PI * 2);
  ctx.fillStyle = '#ffd9b0';
  ctx.fill();
  ctx.strokeStyle = '#3f6fb5';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Mata panik.
  ctx.fillStyle = '#222';
  ctx.beginPath(); ctx.arc(head.x - 4, head.y - 2, 1.8, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(head.x + 4, head.y - 2, 1.8, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(head.x, head.y + 4, 3, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
}

function drawParticles(ctx, world) {
  for (const p of world.particles) {
    const a = Math.max(0, p.life / p.maxLife);
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;
}

function drawFloats(ctx, world) {
  ctx.textAlign = 'center';
  for (const f of world.floats) {
    const a = Math.max(0, f.life / f.maxLife);
    ctx.globalAlpha = a;
    ctx.font = 'bold 16px sans-serif';
    ctx.fillStyle = f.color;
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 3;
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

function drawToolbar(ctx, world, ui) {
  ctx.fillStyle = '#1c2433';
  ctx.fillRect(TOOLBAR.x, TOOLBAR.y, TOOLBAR.w, TOOLBAR.h);
  ctx.fillStyle = '#2c3a52';
  ctx.fillRect(0, TOOLBAR.h - 4, TOOLBAR.w, 4);
  // Logo.
  ctx.fillStyle = '#ffd94a';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('🔧 TUMBLEWORKS', 10, 26);
  ctx.fillStyle = '#9fb2cc';
  ctx.font = '12px sans-serif';
  ctx.fillText('Bengkel Fisika Runtuh', 10, 44);

  TOOLS.forEach((tool, i) => {
    const r = toolButtonRect(i);
    const active = ui.tool === tool.id;
    const x = r.x; // sudah termasuk offset logo
    ctx.fillStyle = active ? '#ffd94a' : '#2c3a52';
    roundRect(ctx, x, r.y, r.w, r.h, 8);
    ctx.fill();
    ctx.fillStyle = active ? '#222' : '#e8eef7';
    ctx.font = '20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(TOOL_ICONS[tool.id] || '•', x + r.w / 2, r.y + 22);
    ctx.font = 'bold 9px sans-serif';
    ctx.fillText(tool.label.toUpperCase(), x + r.w / 2, r.y + 38);
    ctx.fillStyle = active ? '#7a5b00' : '#7d8aa0';
    ctx.font = '9px sans-serif';
    ctx.fillText(`[${tool.key}]`, x + r.w / 2, r.y + 47);
  });

  ACTIONS.forEach((act, i) => {
    const r = actionButtonRect(i);
    const active = act.id === 'pause' && world.paused;
    ctx.fillStyle = active ? '#ff9a3c' : '#2c3a52';
    roundRect(ctx, r.x, r.y, r.w, r.h, 8);
    ctx.fill();
    ctx.fillStyle = '#e8eef7';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(act.id === 'pause' && world.paused ? '▶ Lanjut' : act.label, r.x + r.w / 2, r.y + 20);
    ctx.fillStyle = '#7d8aa0';
    ctx.font = '9px sans-serif';
    ctx.fillText(act.id === 'wind' ? 'tahan 1,6 dtk' : act.id === 'quake' ? 'guncang!' : act.id === 'pause' ? '[Spasi]' : 'hapus semua', r.x + r.w / 2, r.y + 36);
  });
}

function drawModebar(ctx, world, ui) {
  ctx.fillStyle = 'rgba(20,26,38,0.92)';
  ctx.fillRect(MODEBAR.x, MODEBAR.y, MODEBAR.w, MODEBAR.h);
  MODES.forEach((mode, i) => {
    const r = modeButtonRect(i);
    const active = world.mode === mode.id;
    ctx.fillStyle = active ? '#37c978' : '#2c3a52';
    roundRect(ctx, r.x, r.y, r.w, r.h, 6);
    ctx.fill();
    ctx.fillStyle = active ? '#062b16' : '#dfe7f2';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(mode.label, r.x + r.w / 2, r.y + 18);
  });
  // Tombol aksi tantangan (Jalankan / Uji Gempa) di kanan modebar.
  if (world.mode !== 'free') {
    const r = runButtonRect();
    const done = world.challengeState === 'won' || world.challengeState === 'lost';
    const label = world.mode === 'bridge' ? '▶ JALANKAN GEROBAK'
      : world.mode === 'tower' ? '▶ UJI GEMPA'
      : '▶ MULAI BONGKAR';
    ctx.fillStyle = done ? '#555' : '#ff9a3c';
    roundRect(ctx, r.x, r.y, r.w, r.h, 6);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(done ? '↻ ULANGI TANTANGAN' : label, r.x + r.w / 2, r.y + 18);
  }
  // Skor di kanan — di kiri tombol aksi tantangan bila ada (tombol itu
  // menempati x 1062–1262 di baris yang sama; skor di tepi kanan akan
  // menimpa labelnya).
  ctx.fillStyle = '#ffd94a';
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'right';
  const scoreX = world.mode !== 'free' ? runButtonRect().x - 12 : VIEW.width - 12;
  ctx.fillText(`SKOR ${world.score}`, scoreX, 88);
}

function drawBottombar(ctx, world, ui) {
  ctx.fillStyle = 'rgba(20,26,38,0.92)';
  ctx.fillRect(BOTTOMBAR.x, BOTTOMBAR.y, BOTTOMBAR.w, BOTTOMBAR.h);
  ctx.fillStyle = '#dfe7f2';
  ctx.font = '13px sans-serif';
  ctx.textAlign = 'left';
  const tool = TOOLS.find((t) => t.id === ui.tool);
  const mode = MODES.find((m) => m.id === world.mode);
  let line = `${mode.label}: ${mode.goal}`;
  if (world.challengeMsg) line = world.challengeMsg;
  else if (tool) line += `  •  ${tool.label}: ${tool.hint}`;
  ctx.fillText(line.slice(0, 120), 10, 709);
  ctx.textAlign = 'right';
  const budget = world.mode === 'bridge' ? CHALLENGES.bridge.budget - world.spent
    : world.mode === 'tower' ? CHALLENGES.tower.budget - world.spent
    : world.mode === 'demolish' ? `Bom: ${world.bombsUsed}/${CHALLENGES.demolish.maxBombs}`
    : `Benda: ${world.engine.bodies.filter((b) => b.alive).length}`;
  ctx.fillStyle = '#9fe8ff';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText(typeof budget === 'number' ? `Anggaran balok: ${budget}` : budget, VIEW.width - 12, 709);
}

function drawBanner(ctx, world) {
  if (!world.banner) return;
  const b = world.banner;
  const a = Math.min(1, b.life);
  ctx.save();
  ctx.globalAlpha = a;
  ctx.fillStyle = 'rgba(10,14,22,0.82)';
  const w = 520;
  const h = 84;
  roundRect(ctx, (VIEW.width - w) / 2, 150, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = '#ffd94a';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#ffd94a';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(b.text, VIEW.width / 2, 186);
  ctx.fillStyle = '#e8eef7';
  ctx.font = '15px sans-serif';
  ctx.fillText(b.sub, VIEW.width / 2, 212);
  ctx.restore();
}

function drawTitleCard(ctx, world, ui) {
  if (!ui.showTitle) return;
  ctx.fillStyle = 'rgba(10,14,22,0.72)';
  ctx.fillRect(0, MODEBAR.y + MODEBAR.h, VIEW.width, 260);
  ctx.fillStyle = '#ffd94a';
  ctx.font = 'bold 44px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('🔧 TUMBLEWORKS', VIEW.width / 2, 180);
  ctx.fillStyle = '#fff';
  ctx.font = '20px sans-serif';
  ctx.fillText('Bangun. Runtuhkan. Ulangi. — sandbox fisika di bengkel reyot', VIEW.width / 2, 216);
  ctx.fillStyle = '#9fe8ff';
  ctx.font = '16px sans-serif';
  ctx.fillText('Pilih perkakas di atas, seret untuk membangun, lalu tekan Angin atau Gempa.', VIEW.width / 2, 246);
  ctx.fillText('Tantangan: Jembatan • Menara • Bongkar — klik mode di bar hijau.', VIEW.width / 2, 272);
  ctx.fillStyle = '#ffd94a';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText('Klik di mana saja untuk mulai ▶', VIEW.width / 2, 312);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function mixColor(hex1, hex2, t) {
  const p = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const a = p(hex1), b = p(hex2);
  const c = a.map((v, i) => Math.round(v + (b[i] - v) * t));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}
