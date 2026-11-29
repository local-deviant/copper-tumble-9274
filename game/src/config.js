// TUMBLEWORKS — config.js
// Semua angka penyeimbang, definisi material, perkakas, dan tantangan.
// Satu sumber kebenaran untuk penyeimbang; tidak ada logika simulasi di sini.

export const VIEW = { width: 1280, height: 720 };

export const PHYS = {
  gravity: 1500, // px/s^2, ke bawah
  substeps: 3, // langkah integrasi per frame
  iterations: 10, // relaksasi constraint per substep
  damping: 0.999, // redaman kecepatan udara
  groundFriction: 0.86, // gesekan saat menyentuh lantai
  airDrag: 0.9995,
  maxPoints: 900,
  maxConstraints: 1400,
};

// Lantai dan dinding dunia (koordinat dunia = koordinat layar logis).
export const WORLD = {
  floorY: 640,
  leftWallX: 24,
  rightWallX: 1256,
  ceilingY: 96, // bawah toolbar; langit-langit lunak
};

// Material: tampilan + sifat fisik tiap jenis balok.
export const MATERIALS = {
  wood: {
    label: 'Kayu',
    color: '#c98f4e', dark: '#8a5a28', light: '#e8b878',
    density: 1.0, breakStrain: 0.22, cost: 1,
    blurb: 'Ringan dan murah, patah bila terlalu tegang.',
  },
  steel: {
    label: 'Baja',
    color: '#7d8aa0', dark: '#4a5568', light: '#b8c4d8',
    density: 2.2, breakStrain: 0.10, cost: 3,
    blurb: 'Berat dan kuat, tapi kaku: patah tiba-tiba.',
  },
  stone: {
    label: 'Batu',
    color: '#9a938a', dark: '#6b655e', light: '#c9c2b8',
    density: 3.0, breakStrain: 0.06, cost: 2,
    blurb: 'Sangat berat, kuat tekan, rapuh saat jatuh.',
  },
};

// Perkakas di toolbar (urutan tampil = urutan di sini).
export const TOOLS = [
  { id: 'grab', key: '1', label: 'Tarik', hint: 'Seret benda, lempar dengan flick.' },
  { id: 'beam', key: '2', label: 'Kayu', hint: 'Seret untuk memasang balok kayu.' },
  { id: 'steel', key: '3', label: 'Baja', hint: 'Seret untuk memasang balok baja.' },
  { id: 'stone', key: '4', label: 'Batu', hint: 'Seret untuk memasang balok batu.' },
  { id: 'ball', key: '5', label: 'Bola', hint: 'Klik untuk menjatuhkan bola.' },
  { id: 'wheel', key: '6', label: 'Roda', hint: 'Klik untuk roda yang menggelinding.' },
  { id: 'rope', key: '7', label: 'Tali', hint: 'Seret untuk menggantung tali.' },
  { id: 'spring', key: '8', label: 'Pegas', hint: 'Seret untuk memasang pegas lentur.' },
  { id: 'balloon', key: '9', label: 'Balon', hint: 'Klik: balon naik, bisa mengangkat beban.' },
  { id: 'bomb', key: '0', label: 'Bom', hint: 'Klik untuk menaruh bom, klik lagi untuk meledakkan.' },
  { id: 'dummy', key: 'D', label: 'Boneka', hint: 'Boneka kain penabrak yang lucu.' },
  { id: 'erase', key: 'E', label: 'Hapus', hint: 'Klik benda untuk menghapusnya.' },
];

// Aksi di toolbar kanan.
export const ACTIONS = [
  { id: 'wind', label: 'Angin', hint: 'Hembusan angin kencang dari kiri.' },
  { id: 'quake', label: 'Gempa', hint: 'Guncang seluruh bengkel.' },
  { id: 'pause', label: 'Jeda', hint: 'Bekukan / lanjutkan simulasi.' },
  { id: 'clear', label: 'Bersihkan', hint: 'Hapus semua benda buatan pemain.' },
];

export const MODES = [
  { id: 'free', label: 'Bebas', goal: 'Bangun apa saja. Runtuhkan apa saja.' },
  { id: 'bridge', label: 'Jembatan', goal: 'Seberangkan gerobak ke seberang jurang!' },
  { id: 'tower', label: 'Menara', goal: 'Bangun menara setinggi garis, tahan gempa!' },
  { id: 'demolish', label: 'Bongkar', goal: 'Jatuhkan peti target ke lubang. Maks 3 bom!' },
];

export const CHALLENGES = {
  bridge: {
    gapLeft: 520, gapRight: 760, floorY: 640,
    cartStart: { x: 430, y: 581 }, // pelek bawah 2 px di atas lantai (tanpa overlap spawn)
    goalX: 800, budget: 24,
    winText: 'GEROBAK SAMPAI! Jembatanmu kokoh!',
  },
  tower: {
    lineY: 300, baseY: 640, baseLeft: 560, baseRight: 720,
    floorY: 640,
    budget: 30,
    winText: 'MENARA TAHAN GEMPA! Arsitek hebat!',
  },
  demolish: {
    pitLeft: 880, pitRight: 1080, floorY: 640,
    maxBombs: 3,
    winText: 'PETI JATUH KE LUBANG! Pembongkaran bersih!',
  },
};

export const SCORE = {
  breakBeam: 5,
  breakStone: 8,
  explosion: 25,
  dummyHit: 3,
  challengeWin: 200,
  starThresholds: [1, 2, 3], // placeholder, bintang dihitung dari sisa anggaran
};
