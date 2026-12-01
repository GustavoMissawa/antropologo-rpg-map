import { ramp } from './galactic-flight.ts';

export const gasTileSize = 48;
export const gasVariants = 12;
let masks: Uint8Array | undefined;

function lattice(x: number, y: number, seed: number) {
  let h = Math.imul(x, 0x1f123bb5) ^ Math.imul(y, 0x5f356495) ^ Math.imul(seed, 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

function noise(x: number, y: number, seed: number) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const tx = fx * fx * (3 - 2 * fx), ty = fy * fy * (3 - 2 * fy);
  const a = lattice(ix, iy, seed) * (1 - tx) + lattice(ix + 1, iy, seed) * tx;
  const b = lattice(ix, iy + 1, seed) * (1 - tx) + lattice(ix + 1, iy + 1, seed) * tx;
  return a * (1 - ty) + b * ty;
}

/** Procedural opacity, baked once. The particle still owns its world position, shape, and tint. */
export function galacticGasMasks() {
  if (masks) return masks;
  const size = gasTileSize;
  const bytes = new Uint8Array(size * size * gasVariants);
  for (let layer = 0; layer < gasVariants; layer++) {
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const px = (x + .5) / size * 2 - 1, py = (y + .5) / size * 2 - 1;
      const radius = px * px + py * py;
      if (radius >= 1) continue;
      const seed = layer + 1;
      const u = px * 3 + (noise(px * 2.49, py * 2.49, seed) - .5) * 1.9;
      const v = py * 3 + (noise(px * 2.31 + 31, py * 2.31, seed) - .5) * 1.9;
      const density = .60 * noise(u, v, seed) + .28 * noise(2.23 * u + 17, 2.23 * v, seed)
        + .12 * noise(5.42 * u, 5.42 * v, seed);
      const envelope = Math.exp(-radius * 2.15) * (1 - ramp(.43, 1, radius));
      bytes[(layer * size + y) * size + x] = Math.round(255 * Math.min(1, envelope * (.11 + density ** 2 * 1.83)));
    }
  }
  masks = bytes;
  return bytes;
}
