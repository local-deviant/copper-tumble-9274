// TUMBLEWORKS — input.js
// Mouse + keyboard: pilih perkakas, seret membangun, tarik benda, hapus,
// ledakkan bom, ganti mode, dan tombol aksi. Koordinat diubah ke ruang
// logis 1280x720 dari ukuran canvas di layar.

import { VIEW, TOOLS, ACTIONS, MODES } from './config.js';
import { toolButtonRect, actionButtonRect, modeButtonRect, runButtonRect } from './render.js';
import { nearestPoint, bodyOfPoint, removeBody } from './physics.js';
import { spawnBeam, spawnBox, spawnBall, spawnWheel, spawnRope, spawnSpring, spawnBalloon, spawnBomb, spawnDummy } from './parts.js';
import { setMode, doWind, doQuake, startChallengeTest, resetMode, doExplosion, burst, addScore } from './world.js';
import { canPlace, charge } from './challenges.js';
import { sfx, ensureAudio, toggleMute } from './audio.js';

function inRect(x, y, r) {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

export function attachInput(canvas, world, ui) {
  const state = {
    mouse: { x: 0, y: 0, down: false },
    dragStart: null, // {x, y} awal seret membangun
    dragKind: null, // 'beam' | 'rope' | 'spring'
    grab: null, // { pointIndex, lastX, lastY }
  };
  ui.drag = state;

  function toLogical(ev) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((ev.clientX - rect.left) / rect.width) * VIEW.width,
      y: ((ev.clientY - rect.top) / rect.height) * VIEW.height,
    };
  }

  function toolbarHit(x, y) {
    for (let i = 0; i < TOOLS.length; i++) {
      if (inRect(x, y, toolButtonRect(i))) return { type: 'tool', id: TOOLS[i].id };
    }
    for (let i = 0; i < ACTIONS.length; i++) {
      if (inRect(x, y, actionButtonRect(i))) return { type: 'action', id: ACTIONS[i].id };
    }
    return null;
  }

  function modebarHit(x, y) {
    for (let i = 0; i < MODES.length; i++) {
      if (inRect(x, y, modeButtonRect(i))) return { type: 'mode', id: MODES[i].id };
    }
    if (world.mode !== 'free' && inRect(x, y, runButtonRect())) return { type: 'run' };
    return null;
  }

  function doAction(id) {
    ensureAudio();
    if (id === 'wind') { doWind(world); sfx.boing(); }
    else if (id === 'quake') { doQuake(world); sfx.thud(1); }
    else if (id === 'pause') { world.paused = !world.paused; sfx.click(); }
    else if (id === 'clear') {
      for (const b of [...world.engine.bodies]) {
        if (b.kind !== 'cart') removeBody(world.engine, b);
      }
      world.score = Math.max(0, world.score - 10);
      sfx.click();
    }
  }

  function spawnAt(tool, x, y) {
    const e = world.engine;
    if (!canPlace(world, tool)) {
      world.banner = { text: 'ANGGARAN HABIS!', sub: 'Hapus balok atau ulangi tantangan.', life: 1.6 };
      sfx.lose();
      return;
    }
    let body = null;
    if (tool === 'ball') body = spawnBall(e, x, y, 16 + Math.random() * 10, Math.random() < 0.5);
    else if (tool === 'wheel') body = spawnWheel(e, x, y, 22);
    else if (tool === 'balloon') body = spawnBalloon(e, x, y);
    else if (tool === 'bomb') body = spawnBomb(e, x, y);
    else if (tool === 'dummy') body = spawnDummy(e, x, y);
    else if (tool === 'stone') body = spawnBox(e, x, y, 40, 'stone');
    if (body) {
      charge(world, tool);
      world.stats.spawned++;
      if (tool === 'balloon') sfx.pop();
      else if (tool === 'bomb') sfx.click();
      else sfx.thud(0.3);
    }
  }

  function eraseAt(x, y) {
    const hit = nearestPoint(world.engine, x, y, 34);
    if (!hit) return;
    const body = bodyOfPoint(world.engine, hit.index);
    if (!body) return;
    if (body.kind === 'cart') return; // gerobak tantangan tidak bisa dihapus
    burst(world, x, y, 12, '#d8d0c0', 180, 700);
    removeBody(world.engine, body);
    sfx.click();
  }

  function bombAt(x, y) {
    // Klik bom yang ada = ledakkan; kalau tidak ada, taruh bom baru.
    const hit = nearestPoint(world.engine, x, y, 30);
    if (hit) {
      const body = bodyOfPoint(world.engine, hit.index);
      if (body && body.kind === 'bomb') {
        const p = world.engine.points[body.points[0]];
        removeBody(world.engine, body);
        doExplosion(world, p.x, p.y);
        sfx.boom();
        return;
      }
    }
    spawnAt('bomb', x, y);
  }

  canvas.addEventListener('pointerdown', (ev) => {
    ensureAudio();
    const { x, y } = toLogical(ev);
    state.mouse = { x, y, down: true };
    if (ui.showTitle) { ui.showTitle = false; sfx.click(); return; }

    const tb = toolbarHit(x, y);
    if (tb) {
      if (tb.type === 'tool') { ui.tool = tb.id; sfx.click(); }
      else doAction(tb.id);
      return;
    }
    const mb = modebarHit(x, y);
    if (mb) {
      if (mb.type === 'mode') {
        setMode(world, mb.id);
        world.banner = { text: MODES.find((m) => m.id === mb.id).label.toUpperCase(), sub: MODES.find((m) => m.id === mb.id).goal, life: 1.6 };
        sfx.click();
      } else if (mb.type === 'run') {
        if (world.challengeState === 'won' || world.challengeState === 'lost') resetMode(world);
        else startChallengeTest(world);
        sfx.click();
      }
      return;
    }
    if (y < 100 || y > 688) return; // di luar area main

    const tool = ui.tool;
    if (tool === 'grab') {
      const hit = nearestPoint(world.engine, x, y, 46);
      if (hit) state.grab = { pointIndex: hit.index, lastX: x, lastY: y };
    } else if (tool === 'beam' || tool === 'steel' || tool === 'stone' || tool === 'rope' || tool === 'spring') {
      // Semua perkakas garis digambar dengan seret (balok, tali, pegas).
      state.dragStart = { x, y };
      state.dragKind = tool;
    } else if (tool === 'erase') {
      eraseAt(x, y);
    } else if (tool === 'bomb') {
      bombAt(x, y);
    } else {
      spawnAt(tool, x, y);
    }
  });

  canvas.addEventListener('pointermove', (ev) => {
    const { x, y } = toLogical(ev);
    state.mouse = { x, y, down: state.mouse.down };
    if (state.grab) {
      const p = world.engine.points[state.grab.pointIndex];
      if (p && !p.pinned) {
        // Seret: posisi mengikuti mouse, kecepatan dari selisih gerak.
        p.px = p.x - (x - state.grab.lastX) * 1.4;
        p.py = p.y - (y - state.grab.lastY) * 1.4;
        p.x = x;
        p.y = y;
      }
      state.grab.lastX = x;
      state.grab.lastY = y;
    }
  });

  function endDrag() {
    if (state.dragStart && state.dragKind) {
      const { x, y } = state.mouse;
      const s = state.dragStart;
      const kind = state.dragKind;
      if (!canPlace(world, kind === 'beam' ? 'beam' : kind)) {
        world.banner = { text: 'ANGGARAN HABIS!', sub: 'Hapus balok atau ulangi tantangan.', life: 1.6 };
        sfx.lose();
      } else if (kind === 'beam') {
        const b = spawnBeam(world.engine, s.x, s.y, x, y, 'wood');
        if (b) { charge(world, 'beam'); world.stats.spawned++; sfx.thud(0.4); }
      } else if (kind === 'steel') {
        const b = spawnBeam(world.engine, s.x, s.y, x, y, 'steel');
        if (b) { charge(world, 'steel'); world.stats.spawned++; sfx.thud(0.4); }
      } else if (kind === 'stone') {
        const b = spawnBeam(world.engine, s.x, s.y, x, y, 'stone');
        if (b) { charge(world, 'stone'); world.stats.spawned++; sfx.thud(0.4); }
      } else if (kind === 'rope') {
        const b = spawnRope(world.engine, s.x, s.y, x, y);
        if (b) { world.stats.spawned++; sfx.boing(); }
      } else if (kind === 'spring') {
        const b = spawnSpring(world.engine, s.x, s.y, x, y);
        if (b) { world.stats.spawned++; sfx.boing(); }
      }
    }
    state.dragStart = null;
    state.dragKind = null;
    state.grab = null;
    state.mouse.down = false;
  }

  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('pointerleave', () => { state.grab = null; });

  window.addEventListener('keydown', (ev) => {
    if (ev.repeat) return;
    const k = ev.key.toLowerCase();
    const tool = TOOLS.find((t) => t.key.toLowerCase() === k);
    if (tool) { ui.tool = tool.id; sfx.click(); return; }
    if (ev.code === 'Space') { ev.preventDefault(); world.paused = !world.paused; }
    else if (k === 'm') { const m = toggleMute(); world.banner = { text: m ? 'SUARA MATI' : 'SUARA HIDUP', sub: '', life: 1 }; }
    else if (k === 'r') { resetMode(world); }
    else if (k === 'v') setMode(world, 'free');
    else if (k === 'b') setMode(world, 'bridge');
    else if (k === 't') setMode(world, 'tower');
    else if (k === 'n') setMode(world, 'demolish');
    else if (k === 'enter' && world.mode !== 'free') {
      if (world.challengeState === 'won' || world.challengeState === 'lost') resetMode(world);
      else startChallengeTest(world);
    }
  });

  return state;
}
