/**
 * Pip's face: 19 × 14 LED matrix on a 164 × 124 screen.
 * Ported from PipLogin's dot-matrix renderer with theme-reactive LED palette,
 * talking/listening pulses, and scrolling bitmap text for model switches.
 */
export const TAU = Math.PI * 2;
export const cl = (v: number) => Math.min(1, Math.max(0, v));
export const L = (a: number, b: number, k: number) => a + (b - a) * k;
export const sm = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
export const hash = (i: number) => {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

export const COLS = 19;
export const ROWS = 14;
const PITCH = 8;
const DOT = 5.4;
const RADIUS = 1.8;
const GLOW_R = 4.2;
const OX = (164 - (COLS - 1) * PITCH) / 2;
const OY = (124 - (ROWS - 1) * PITCH) / 2;

export const SCREEN = { w: 164, h: 124, dpr: 2 };

export type Expr =
  | 'idle'
  | 'blink'
  | 'read'
  | 'star'
  | 'heart'
  | 'happy'
  | 'sleepy'
  | 'shy'
  | 'cross'
  | 'load'
  | 'talk'
  | 'wave'
  | 'off';

const E: Record<Exclude<Expr, 'load' | 'talk'>, string[]> = {
  idle: [
    '..###..',
    '.#####.',
    '#######',
    '#######',
    '#######',
    '#######',
    '.#####.',
    '..###..',
    '.......',
  ],
  blink: [
    '.......',
    '.......',
    '.......',
    '.......',
    '#######',
    '.......',
    '.......',
    '.......',
    '.......',
  ],
  read: [
    '.......',
    '.......',
    '.......',
    '.#####.',
    '#######',
    '#######',
    '.#####.',
    '.......',
    '.......',
  ],
  star: [
    '...#...',
    '...#...',
    '..###..',
    '#######',
    '..###..',
    '..#.#..',
    '.#...#.',
    '.......',
    '.......',
  ],
  heart: [
    '.......',
    '.##.##.',
    '#######',
    '#######',
    '.#####.',
    '..###..',
    '...#...',
    '.......',
    '.......',
  ],
  happy: [
    '.......',
    '.......',
    '..###..',
    '.#...#.',
    '#.....#',
    '.......',
    '.......',
    '.......',
    '.......',
  ],
  wave: [
    '.......',
    '..###..',
    '.#...#.',
    '#.....#',
    '.......',
    '.......',
    '.......',
    '.......',
    '.......',
  ],
  sleepy: [
    '.......',
    '.......',
    '.......',
    '.......',
    '.......',
    '#######',
    '.#####.',
    '.......',
    '.......',
  ],
  shy: [
    '.......',
    '.......',
    '.......',
    '.......',
    '.#####.',
    '#######',
    '.......',
    '.......',
    '.......',
  ],
  cross: [
    '#.....#',
    '.#...#.',
    '..#.#..',
    '...#...',
    '..#.#..',
    '.#...#.',
    '#.....#',
    '.......',
    '.......',
  ],
  off: [
    '.......',
    '.......',
    '.......',
    '.......',
    '.......',
    '.......',
    '.......',
    '.......',
    '.......',
  ],
};

const RING: [number, number][] = [
  [3, 1],
  [5, 2],
  [6, 4],
  [5, 6],
  [3, 7],
  [1, 6],
  [0, 4],
  [1, 2],
];

const EYE_COLS = [2, 10];
const FIXED: Expr[] = ['sleepy', 'happy', 'wave', 'heart', 'star', 'load', 'shy', 'cross', 'talk'];
export const free = (n: Expr) => !FIXED.includes(n);

export function bitmap(
  name: Expr,
  gx: number,
  gy: number,
  t: number,
  mask?: [number, number]
): Float32Array {
  const g = new Float32Array(COLS * ROWS);

  if (name === 'talk') {
    const eyes = E.happy;
    EYE_COLS.forEach((ex, ei) => {
      if (mask && mask[ei]) return;
      for (let r = 0; r < 9; r++) {
        for (let c = 0; c < 7; c++) {
          if (eyes[r][c] === '#') {
            const x = ex + c;
            const y = 1 + r;
            if (x >= 0 && x < COLS && y >= 0 && y < ROWS) g[y * COLS + x] = 1;
          }
        }
      }
    });

    // Animated voice equalizer / mouth on rows 9..12, cols 5..13
    const phase = t * 11;
    const cols = [6, 7, 8, 9, 10, 11, 12];
    cols.forEach((x, idx) => {
      const dist = Math.abs(idx - 3);
      const wave = 0.5 + 0.5 * Math.sin(phase - idx * 0.9);
      const amp = (1 - dist * 0.22) * (0.35 + 0.65 * wave);
      g[10 * COLS + x] = Math.max(0.4, amp);
      if (amp > 0.55) {
        g[9 * COLS + x] = amp * 0.85;
        g[11 * COLS + x] = amp * 0.85;
      }
      if (amp > 0.85 && dist <= 1) {
        g[12 * COLS + x] = 0.65;
      }
    });
    return g;
  }

  EYE_COLS.forEach((ex, ei) => {
    if (mask && mask[ei]) return;
    if (name === 'load') {
      RING.forEach(([c, r], j) => {
        const ph = (((j / 8 - t * 1.6) % 1) + 1) % 1;
        const v = 0.25 + 0.75 * Math.pow(1 - ph, 3);
        const x = ex + c;
        const y = 3 + r;
        if (x >= 0 && x < COLS && y >= 0 && y < ROWS) {
          g[y * COLS + x] = v;
        }
      });
      return;
    }

    const b = E[name];
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 7; c++) {
        if (b[r][c] === '#') {
          const x = ex + c + gx;
          const y = 2 + r + gy;
          if (x >= 0 && x < COLS && y >= 0 && y < ROWS) g[y * COLS + x] = 1;
        }
      }
    }
  });

  // Little smile on wave
  if (name === 'wave') {
    const mouth = [
      [7, 9],
      [8, 10],
      [9, 10],
      [10, 10],
      [11, 9],
    ];
    for (const [mx, my] of mouth) {
      g[my * COLS + mx] = 0.92;
    }
  }

  return g;
}

/** 4×6 bitmap font for scrolling model names on Pip's LED screen */
const FONT_4X6: Record<string, string[]> = {
  A: ['.##.', '#..#', '####', '#..#', '#..#', '#..#'],
  B: ['###.', '#..#', '###.', '#..#', '#..#', '###.'],
  C: ['.###', '#...', '#...', '#...', '#...', '.###'],
  D: ['###.', '#..#', '#..#', '#..#', '#..#', '###.'],
  E: ['####', '#...', '###.', '#...', '#...', '####'],
  F: ['####', '#...', '###.', '#...', '#...', '#...'],
  G: ['.###', '#...', '#.##', '#..#', '#..#', '.###'],
  H: ['#..#', '#..#', '####', '#..#', '#..#', '#..#'],
  I: ['###', '.#.', '.#.', '.#.', '.#.', '###'],
  J: ['..##', '...#', '...#', '...#', '#..#', '.##.'],
  K: ['#..#', '#.#.', '##..', '#.#.', '#..#', '#..#'],
  L: ['#...', '#...', '#...', '#...', '#...', '####'],
  M: ['#...#', '##.##', '#.#.#', '#...#', '#...#', '#...#'],
  N: ['#..#', '##.#', '#.##', '#..#', '#..#', '#..#'],
  O: ['.##.', '#..#', '#..#', '#..#', '#..#', '.##.'],
  P: ['###.', '#..#', '###.', '#...', '#...', '#...'],
  Q: ['.##.', '#..#', '#..#', '#.##', '.###', '...#'],
  R: ['###.', '#..#', '###.', '#.#.', '#..#', '#..#'],
  S: ['.###', '#...', '.##.', '...#', '...#', '###.'],
  T: ['####', '.#..', '.#..', '.#..', '.#..', '.#..'],
  U: ['#..#', '#..#', '#..#', '#..#', '#..#', '.##.'],
  V: ['#..#', '#..#', '#..#', '#..#', '.##.', '.##.'],
  W: ['#...#', '#...#', '#.#.#', '#.#.#', '##.##', '#...#'],
  X: ['#..#', '#..#', '.##.', '.##.', '#..#', '#..#'],
  Y: ['#..#', '#..#', '.##.', '.#..', '.#..', '.#..'],
  Z: ['####', '...#', '..#.', '.#..', '#...', '####'],
  '0': ['.##.', '#..#', '#..#', '#..#', '#..#', '.##.'],
  '1': ['.#.', '##.', '.#.', '.#.', '.#.', '###'],
  '2': ['###.', '...#', '.##.', '#...', '#...', '####'],
  '3': ['###.', '...#', '.##.', '...#', '...#', '###.'],
  '4': ['#..#', '#..#', '####', '...#', '...#', '...#'],
  '5': ['####', '#...', '###.', '...#', '...#', '###.'],
  '6': ['.###', '#...', '###.', '#..#', '#..#', '.##.'],
  '7': ['####', '...#', '..#.', '.#..', '.#..', '.#..'],
  '8': ['.##.', '#..#', '.##.', '#..#', '#..#', '.##.'],
  '9': ['.##.', '#..#', '.###', '...#', '...#', '###.'],
  '.': ['.', '.', '.', '.', '.', '#'],
  '-': ['...', '...', '###', '...', '...', '...'],
  '+': ['...', '.#.', '###', '.#.', '...', '...'],
  ' ': ['..', '..', '..', '..', '..', '..'],
};

function normalizeLedText(text: string): string {
  return text
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Z0-9.\-+ ]/g, '');
}

export function measureTextCols(text: string): number {
  const clean = normalizeLedText(text);
  let width = 0;
  for (let i = 0; i < clean.length; i++) {
    const glyph = FONT_4X6[clean[i]] ?? FONT_4X6[' '];
    width += glyph[0].length + (i < clean.length - 1 ? 1 : 0);
  }
  return width;
}

export function textBitmap(text: string, scrollX: number): Float32Array {
  const g = new Float32Array(COLS * ROWS);
  const clean = normalizeLedText(text);
  const startRow = 4; // 6 rows tall centered inside 14 rows (4..9)

  let cursorCol = Math.round(scrollX);
  for (let i = 0; i < clean.length; i++) {
    const glyph = FONT_4X6[clean[i]] ?? FONT_4X6[' '];
    const w = glyph[0].length;
    for (let r = 0; r < glyph.length; r++) {
      for (let c = 0; c < w; c++) {
        if (glyph[r][c] === '#') {
          const x = cursorCol + c;
          const y = startRow + r;
          if (x >= 0 && x < COLS && y >= 0 && y < ROWS) {
            g[y * COLS + x] = 1;
          }
        }
      }
    }
    cursorCol += w + 1;
  }

  // Subtle top/bottom border dots to frame scrolling model badge
  for (let x = 1; x < COLS - 1; x += 2) {
    g[1 * COLS + x] = 0.28;
    g[12 * COLS + x] = 0.28;
  }
  return g;
}

export function hexToRgb(hex: string): [number, number, number] {
  const normalized = hex.replace('#', '').trim();
  if (normalized.length === 3) {
    const r = parseInt(normalized[0] + normalized[0], 16);
    const g = parseInt(normalized[1] + normalized[1], 16);
    const b = parseInt(normalized[2] + normalized[2], 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) return [r, g, b];
  } else if (normalized.length === 6) {
    const r = parseInt(normalized.slice(0, 2), 16);
    const g = parseInt(normalized.slice(2, 4), 16);
    const b = parseInt(normalized.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) return [r, g, b];
  }
  return [143, 240, 194];
}

export interface LedPalette {
  litRgb: [number, number, number];
  glowRgb: [number, number, number];
}

export function buildThemeLedPalette(accentHex?: string): LedPalette {
  if (!accentHex) {
    return {
      litRgb: [232, 250, 240],
      glowRgb: [143, 240, 194],
    };
  }
  const [r, g, b] = hexToRgb(accentHex);
  // Blend with crisp bright LED phosphor white so dots stay bright on #0A0A0B glass
  const litRgb: [number, number, number] = [
    Math.round(r * 0.42 + 250 * 0.58),
    Math.round(g * 0.42 + 250 * 0.58),
    Math.round(b * 0.42 + 245 * 0.58),
  ];
  const glowRgb: [number, number, number] = [
    Math.min(255, Math.round(r * 0.78 + 255 * 0.22)),
    Math.min(255, Math.round(g * 0.78 + 255 * 0.22)),
    Math.min(255, Math.round(b * 0.78 + 255 * 0.22)),
  ];
  return { litRgb, glowRgb };
}

export const ERROR_LED_PALETTE: LedPalette = {
  litRgb: [255, 212, 208],
  glowRgb: [255, 107, 97],
};

export function drawLED(
  led: CanvasRenderingContext2D,
  glow: CanvasRenderingContext2D,
  A: Float32Array,
  B: Float32Array,
  k: number,
  palette?: LedPalette
) {
  const pal = palette ?? buildThemeLedPalette();
  const [lr, lg, lb] = pal.litRgb;
  const [gr, gg, gb] = pal.glowRgb;

  [led, glow].forEach((c) => {
    c.setTransform(SCREEN.dpr, 0, 0, SCREEN.dpr, 0, 0);
    c.clearRect(0, 0, SCREEN.w, SCREEN.h);
  });

  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const i = y * COLS + x;
      const kk = sm(cl((k - hash(i) * 0.4) / 0.6));
      const v = L(A[i], B[i], kk);
      const px = OX + x * PITCH;
      const py = OY + y * PITCH;

      led.fillStyle = 'rgba(255,255,255,.045)';
      led.beginPath();
      led.roundRect(px - DOT / 2, py - DOT / 2, DOT, DOT, RADIUS);
      led.fill();

      if (v > 0.01) {
        led.fillStyle = `rgba(${lr},${lg},${lb},${v})`;
        led.beginPath();
        led.roundRect(px - DOT / 2, py - DOT / 2, DOT, DOT, RADIUS);
        led.fill();

        glow.fillStyle = `rgba(${gr},${gg},${gb},${v * 0.85})`;
        glow.beginPath();
        glow.arc(px, py, GLOW_R, 0, TAU);
        glow.fill();
      }
    }
  }
}
