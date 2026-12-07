const LIVE = false;
const COLS = 560;
const PERIOD = 16000;
const RISE = 150;
const FADE_UP = 0.22;
const FADE_DOWN = 0.12;
const FRAME = 1000 / 30;
const TILE = 160;
const SRC = { x: 600, y: 609, w: 2480, h: 3508 };

const BAYER = new Float32Array([
  0, 32, 8, 40, 2, 34, 10, 42,
  48, 16, 56, 24, 50, 18, 58, 26,
  12, 44, 4, 36, 14, 46, 6, 38,
  60, 28, 52, 20, 62, 30, 54, 22,
  3, 35, 11, 43, 1, 33, 9, 41,
  51, 19, 59, 27, 49, 17, 57, 25,
  15, 47, 7, 39, 13, 45, 5, 37,
  63, 31, 55, 23, 61, 29, 53, 21,
]);

export function initField() {
  if (!LIVE) return;

  const still = document.querySelector('.hero img.field');
  if (!still || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const canvas = document.createElement('canvas');
  canvas.className = 'field field-live';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.hidden = true;
  still.insertAdjacentElement('afterend', canvas);

  const hero = still.parentElement;
  mountField(still, canvas, hero).catch(() => {
    canvas.remove();
    hero.classList.remove('field-playing');
  });
}

async function mountField(still, canvas, hero) {
  const rows = Math.round(COLS * (SRC.h / SRC.w));
  const plate = await loadPlate(still.src, rows);
  const density = plateDensity(plate, rows);
  const structure = boxBlur(density, COLS, rows, 5);
  const band = smokeBand(structure, COLS, rows);
  const noise = makeNoise(TILE);
  const ink = readInk();
  const active = activePixels(band, density);
  const sway = new Float32Array(rows);
  const riseK = TILE / RISE;

  canvas.width = COLS;
  canvas.height = rows;
  const ctx = canvas.getContext('2d', { alpha: true });
  const image = ctx.createImageData(COLS, rows);
  const data = image.data;
  paintAll(data, density, COLS, rows, ink);

  let running = false;
  let raf = 0;
  let onScreen = true;
  let last = 0;

  const draw = (now) => {
    const p = (now % PERIOD) / PERIOD;
    const ang = p * Math.PI * 2;
    const scroll = p * TILE;
    for (let y = 0; y < rows; y++) {
      sway[y] = Math.sin(y * 0.012) * 8 + Math.sin(y * 0.02 + ang) * 3;
    }

    for (let n = 0; n < active.length; n++) {
      const i = active[n];
      const x = i % COLS;
      const y = (i / COLS) | 0;
      const lift = band[i];
      const u = x * riseK * 0.65 + sway[y];
      const vv = y * riseK + scroll;
      const n1 = sampleNoise(noise, u, vv);
      const n2 = sampleNoise(noise, u * 2.1 + 48, y * riseK * 2.1 + scroll);
      const f = n1 * 0.7 + n2 * 0.3;
      const wisp = f <= 0.58 ? 0 : (f - 0.58) / 0.42;
      let v = density[i] + wisp * lift;
      if (v > 1) v = 1;
      writePixel(data, i, x, y, v, ink);
    }

    ctx.putImageData(image, 0, 0);
  };

  const tick = (now) => {
    if (!running) return;
    raf = requestAnimationFrame(tick);
    if (now - last < FRAME) return;
    last = now;
    draw(now);
  };

  const play = () => {
    if (running) return;
    running = true;
    raf = requestAnimationFrame(tick);
  };

  const pause = () => {
    running = false;
    cancelAnimationFrame(raf);
  };

  draw(0);
  canvas.hidden = false;
  hero.classList.add('field-playing');

  const watcher = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    if (onScreen && !document.hidden) play();
    else pause();
  });
  watcher.observe(hero);

  document.addEventListener('visibilitychange', () => {
    if (document.hidden || !onScreen) pause();
    else play();
  });

  if (!document.hidden) play();
}

function sampleNoise(noise, u, v) {
  const size = TILE;
  u = ((u % size) + size) % size;
  v = ((v % size) + size) % size;
  const x0 = u | 0;
  const y0 = v | 0;
  const x1 = (x0 + 1) % size;
  const y1 = (y0 + 1) % size;
  const tx = u - x0;
  const ty = v - y0;
  const n00 = noise[y0 * size + x0];
  const n10 = noise[y0 * size + x1];
  const n01 = noise[y1 * size + x0];
  const n11 = noise[y1 * size + x1];
  const a = n00 + (n10 - n00) * tx;
  return a + (n01 + (n11 - n01) * tx - a) * ty;
}

function paintAll(data, density, cols, rows, ink) {
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const i = y * cols + x;
      writePixel(data, i, x, y, density[i], ink);
    }
  }
}

function writePixel(data, i, x, y, v, ink) {
  const o = i << 2;
  let on = false;
  if (v >= 0.92) on = true;
  else if (v > 0.045) on = v >= (BAYER[((y & 7) << 3) + (x & 7)] + 0.5) / 64;
  if (on) {
    data[o] = ink[0];
    data[o + 1] = ink[1];
    data[o + 2] = ink[2];
    data[o + 3] = 255;
  } else {
    data[o] = 0;
    data[o + 1] = 0;
    data[o + 2] = 0;
    data[o + 3] = 0;
  }
}

function activePixels(band, density) {
  let count = 0;
  for (let i = 0; i < band.length; i++) if (band[i] > 0.02 && density[i] < 0.9) count++;
  const active = new Int32Array(count);
  let n = 0;
  for (let i = 0; i < band.length; i++) if (band[i] > 0.02 && density[i] < 0.9) active[n++] = i;
  return active;
}

function smokeBand(structure, cols, rows) {
  const band = new Float32Array(cols * rows);
  const up = rows * FADE_UP;
  const down = rows * FADE_DOWN;
  for (let x = 0; x < cols; x++) {
    let horizon = rows - 1;
    for (let y = 0; y < rows; y++) {
      if (structure[y * cols + x] > 0.16) {
        horizon = y;
        break;
      }
    }
    for (let y = 0; y < rows; y++) {
      const dy = horizon - y;
      const raw = dy >= 0 ? 1 - clamp(dy / up, 0, 1) : 0.4 * (1 - clamp(-dy / down, 0, 1));
      band[y * cols + x] = raw * raw * (3 - 2 * raw);
    }
  }
  return band;
}

function plateDensity(plate, rows) {
  const canvas = document.createElement('canvas');
  canvas.width = COLS;
  canvas.height = rows;
  const ctx = canvas.getContext('2d', { alpha: true, willReadFrequently: true });
  ctx.drawImage(plate, 0, 0, COLS, rows);
  const pixels = ctx.getImageData(0, 0, COLS, rows).data;
  const density = new Float32Array(COLS * rows);
  for (let i = 0, p = 0; i < density.length; i++, p += 4) {
    const alpha = pixels[p + 3] / 255;
    const lum = (pixels[p] + pixels[p + 1] + pixels[p + 2]) / (3 * 255);
    let coverage = 0;
    if (alpha > 0.04 && alpha < 0.98) coverage = alpha;
    else if (alpha >= 0.98) coverage = lum <= 0.2 ? 1 : 1 - (lum - 0.12) / 0.88;
    density[i] = coverage >= 0.97 ? 1 : coverage <= 0.025 ? 0 : coverage;
  }
  return density;
}

async function loadPlate(src, rows) {
  const text = await fetch(src).then((response) => {
    if (!response.ok) throw new Error('field svg missing');
    return response.text();
  });
  const match = text.match(/data:image\/png;base64,([^"]+)/);
  if (!match) throw new Error('field png missing');
  const bin = atob(match[1]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return createImageBitmap(new Blob([bytes], { type: 'image/png' }), SRC.x, SRC.y, SRC.w, SRC.h, {
    resizeWidth: COLS,
    resizeHeight: rows,
    resizeQuality: 'high',
  });
}

function boxBlur(src, cols, rows, radius) {
  const tmp = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  const win = radius * 2 + 1;

  for (let y = 0; y < rows; y++) {
    const row = y * cols;
    let sum = 0;
    for (let x = -radius; x <= radius; x++) sum += src[row + clamp(x, 0, cols - 1)];
    for (let x = 0; x < cols; x++) {
      tmp[row + x] = sum / win;
      sum -= src[row + clamp(x - radius, 0, cols - 1)];
      sum += src[row + clamp(x + radius + 1, 0, cols - 1)];
    }
  }

  for (let x = 0; x < cols; x++) {
    let sum = 0;
    for (let y = -radius; y <= radius; y++) sum += tmp[clamp(y, 0, rows - 1) * cols + x];
    for (let y = 0; y < rows; y++) {
      out[y * cols + x] = sum / win;
      sum -= tmp[clamp(y - radius, 0, rows - 1) * cols + x];
      sum += tmp[clamp(y + radius + 1, 0, rows - 1) * cols + x];
    }
  }

  return out;
}

function makeNoise(size) {
  const lattice = 5;
  const data = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const fy = (y / size) * lattice;
    const iy = Math.floor(fy);
    const y0 = iy % lattice;
    const y1 = (y0 + 1) % lattice;
    const ty = fy - iy;
    const sy = ty * ty * (3 - 2 * ty);
    for (let x = 0; x < size; x++) {
      const fx = (x / size) * lattice;
      const ix = Math.floor(fx);
      const x0 = ix % lattice;
      const x1 = (x0 + 1) % lattice;
      const tx = fx - ix;
      const sx = tx * tx * (3 - 2 * tx);
      const v00 = hash(x0, y0);
      const v10 = hash(x1, y0);
      const v01 = hash(x0, y1);
      const v11 = hash(x1, y1);
      data[y * size + x] = v00 + (v10 - v00) * sx + (v01 - v00 + (v00 - v10 - v01 + v11) * sx) * sy;
    }
  }
  return data;
}

function readInk() {
  const raw = getComputedStyle(document.documentElement).getPropertyValue('--ink').trim();
  const match = /^#([\da-f]{6})$/i.exec(raw);
  if (!match) return [0x1e, 0x1e, 0x1e];
  const hex = match[1];
  return [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)];
}

function hash(ix, iy) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function clamp(value, min, max) {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}
