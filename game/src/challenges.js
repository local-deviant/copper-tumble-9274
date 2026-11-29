// TUMBLEWORKS — challenges.js
// Aturan anggaran tantangan + label tombol jalankan. Satu tempat supaya
// anggarannya konsisten antara input, render, dan penilaian.

import { CHALLENGES } from './config.js';

export function budgetLeft(world) {
  if (world.mode === 'bridge') return CHALLENGES.bridge.budget - world.spent;
  if (world.mode === 'tower') return CHALLENGES.tower.budget - world.spent;
  return Infinity;
}

export function bombsLeft(world) {
  if (world.mode !== 'demolish') return Infinity;
  return CHALLENGES.demolish.maxBombs - world.bombsUsed;
}

// Biaya penempatan satu benda dalam mode tantangan (mode bebas gratis).
export function placementCost(world, toolId) {
  if (world.mode === 'free') return 0;
  if (world.mode === 'demolish') return toolId === 'bomb' ? 0 : 0; // demolish: bom dibatasi jumlah, bukan anggaran
  if (toolId === 'beam' || toolId === 'steel' || toolId === 'stone') return 1;
  return 0;
}

export function canPlace(world, toolId) {
  if (world.mode === 'demolish' && toolId === 'bomb') return bombsLeft(world) > 0;
  return budgetLeft(world) >= placementCost(world, toolId);
}

export function charge(world, toolId) {
  world.spent += placementCost(world, toolId);
  if (world.mode === 'demolish' && toolId === 'bomb') world.bombsUsed++;
}

export function runLabel(world) {
  if (world.challengeState === 'won' || world.challengeState === 'lost') return '↻ ULANGI TANTANGAN';
  if (world.mode === 'bridge') return '▶ JALANKAN GEROBAK';
  if (world.mode === 'tower') return '▶ UJI GEMPA';
  if (world.mode === 'demolish') return '▶ MULAI BONGKAR';
  return '';
}
