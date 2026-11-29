// TUMBLEWORKS — main.js
// Titik masuk game: loop tetap 60 fps, kabel input/render/audio,
// mode screenshot (?shot=...), dan status untuk alat uji.

import { VIEW } from './config.js';
import { createWorld, updateWorld } from './world.js';
import { drawWorld } from './render.js';
import { attachInput } from './input.js';
import { stageShot, advanceShot } from './shots.js';
import { sfx } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  canvas.style.width = `${Math.floor(VIEW.width * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW.height * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = parseInt(params.get('seed') || '1', 10);

const world = createWorld(seed);
const ui = { tool: 'grab', showTitle: !shotName, drag: null };
attachInput(canvas, world, ui);

// Mode screenshot: bangun adegan, jalankan langkah, bekukan, tandai siap.
let shot = null;
let shotFrame = 0;
let shotDone = false;
if (shotName) {
  ui.showTitle = false;
  shot = stageShot(world, shotName, seed);
  if (!shot) {
    document.title = 'SHOT-ERROR';
  } else {
    world.paused = false;
  }
}

let last = performance.now();
let fpsAccum = 0;
let fpsCount = 0;
let fps = 0;

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  if (shot) {
    if (!shotDone) {
      updateWorld(world, 1 / 60);
      shotFrame++;
      if (world.pendingBlast !== undefined) {
        // advanceShot menangani ledakan terjadwal.
      }
      if (advanceShot(world, shot, shotFrame)) {
        shotDone = true;
        world.paused = true;
        document.title = 'SHOT-READY';
        statusEl.textContent = `Screenshot ${shotName} siap (${shotFrame} frame).`;
      }
    }
  } else {
    updateWorld(world, dt);
    // Suara tumbukan & patah (dibatasi supaya tidak berisik).
    if (world.engine.impacts.length > 0) {
      const loudest = world.engine.impacts.reduce((m, i) => Math.max(m, i.power), 0);
      if (loudest > 0.5) sfx.thud(loudest);
    }
    if (world.lastBreaks && world.lastBreaks.length > 0) sfx.snap();
    if (world.challengeState === 'won' && !world._winPlayed) {
      world._winPlayed = true;
      sfx.win();
    }
    if (world.challengeState === 'lost' && !world._losePlayed) {
      world._losePlayed = true;
      sfx.lose();
    }
    if (world.challengeState === 'idle') { world._winPlayed = false; world._losePlayed = false; }
  }

  // Gambar pratinjau seret (garis balok/tali/pegas).
  drawWorld(ctx, world, ui);
  if (ui.drag && ui.drag.dragStart) {
    const s = ui.drag.dragStart;
    const m = ui.drag.mouse;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,217,74,0.9)';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(m.x, m.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ffd94a';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${Math.round(Math.hypot(m.x - s.x, m.y - s.y))} px`, (s.x + m.x) / 2 + 10, (s.y + m.y) / 2);
    ctx.restore();
  }

  fpsAccum += dt;
  fpsCount++;
  if (fpsAccum >= 0.5) {
    fps = Math.round(fpsCount / fpsAccum);
    fpsAccum = 0;
    fpsCount = 0;
    statusEl.textContent = `TUMBLEWORKS — mode ${world.mode}, skor ${world.score}, ${fps} fps, ${world.engine.bodies.filter((b) => b.alive).length} benda.`;
  }

  requestAnimationFrame(frame);
}

// Ekspos untuk alat uji otomatis (Playwright): window.__game.
window.__game = {
  world,
  ui,
  get fps() { return fps; },
  get shotReady() { return shotDone; },
};

requestAnimationFrame(frame);
