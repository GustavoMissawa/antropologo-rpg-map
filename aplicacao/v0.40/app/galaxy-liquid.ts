export const liquidRefractionScale = 224;

export function refractGas(source: ImageData, output: ImageData, field: ImageData, width: number, height: number) {
  const {width: w, height: h, data: gas} = source;
  const {width: fw, height: fh, data: offsets} = field;
  const target = output.data;
  target.set(gas);

  for (let y = 0, index = 0; y < h; y++) {
    const fy = Math.min(fh - 1, Math.max(0, (y + .5) * fh / h - .5));
    const row = Math.floor(fy), v = fy - row;
    const nextRow = Math.min(row + 1, fh - 1);
    for (let x = 0; x < w; x++, index += 4) {
      const fx = Math.min(fw - 1, Math.max(0, (x + .5) * fw / w - .5));
      const col = Math.floor(fx), u = fx - col;
      const nextCol = Math.min(col + 1, fw - 1);
      const a = (row * fw + col) * 4, b = (row * fw + nextCol) * 4;
      const c = (nextRow * fw + col) * 4, d = (nextRow * fw + nextCol) * 4;
      const rg = (a: number, b: number, c: number, d: number) =>
        (offsets[a] * (1 - u) + offsets[b] * u) * (1 - v) +
        (offsets[c] * (1 - u) + offsets[d] * u) * v;
      const dx = (rg(a, b, c, d) - 128) / 255 * liquidRefractionScale;
      const dy = (rg(a + 1, b + 1, c + 1, d + 1) - 128) / 255 * liquidRefractionScale;
      const density = rg(a + 2, b + 2, c + 2, d + 2) / 128;
      if (Math.abs(dx) < .001 && Math.abs(dy) < .001 && density === 1) continue;
      const sx = Math.min(w - 1, Math.max(0, x + dx * w / width));
      const sy = Math.min(h - 1, Math.max(0, y + dy * h / height));
      const ix = Math.floor(sx), iy = Math.floor(sy), tx = sx - ix, ty = sy - iy;
      const left = (iy * w + ix) * 4;
      const right = left + (ix + 1 < w ? 4 : 0);
      const below = iy + 1 < h ? w * 4 : 0;
      for (let k = 0; k < 4; k++) {
        target[index + k] = (gas[left + k] * (1 - tx) + gas[right + k] * tx) * (1 - ty)
          + (gas[left + below + k] * (1 - tx) + gas[right + below + k] * tx) * ty;
      }
      target[index + 3] = target[index + 3] * density;
    }
  }
}

export type GalaxyLiquidFrame = {bookId: string; field: ImageData | null};

export type NebulaDensity = {width: number; height: number; alpha: Uint8Array};

export function nebulaDensity(rgba: Uint8Array | Uint8ClampedArray, width: number, height: number, flipped = false): NebulaDensity {
  const w = Math.min(112, width), h = Math.min(112, height);
  const alpha = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const row = Math.floor((y + .5) * height / h);
    const sourceY = flipped ? height - 1 - row : row;
    for (let x = 0; x < w; x++) {
      alpha[y * w + x] = rgba[(sourceY * width + Math.floor((x + .5) * width / w)) * 4 + 3];
    }
  }
  return {width: w, height: h, alpha};
}

// 0.55/s in the faster study, slowed by four. Recovery changes coordinates only.
const returnRate = .1375;

export function createNebulaFlow(viewWidth: number, viewHeight: number,
    makeImage = (width: number, height: number) => new ImageData(width, height)) {
  const step = Math.max(4, viewWidth / 168, viewHeight / 128);
  const width = Math.ceil(viewWidth / step), height = Math.ceil(viewHeight / step);
  const cellX = viewWidth / width, cellY = viewHeight / height;
  const image = makeImage(width, height);
  const offsets = new Float32Array(width * height * 2);
  const previous = new Float32Array(offsets.length);
  const reachScale = 2 / 3;
  const radius = Math.max(69, Math.min(126, Math.min(viewWidth, viewHeight) * .16)) * reachScale;
  const limit = radius * .72;
  const encoding = 255 / liquidRefractionScale;

  function bound(value: number, maximum: number) {
    return Math.min(maximum, Math.max(0, value));
  }

  function contact(x: number, y: number, source: NebulaDensity) {
    const {width: w, height: h, alpha} = source;
    const cell = (Math.floor(bound(y / cellY, height - 1)) * width + Math.floor(bound(x / cellX, width - 1))) * 2;
    const col = Math.floor(bound((x + offsets[cell]) * w / viewWidth, w - 1));
    const row = Math.floor(bound((y + offsets[cell + 1]) * h / viewHeight, h - 1));
    return alpha[row * w + col] / 255;
  }

  function push(x: number, y: number, dx: number, dy: number, source: NebulaDensity,
      mask: (x: number, y: number) => number) {
    const speed = Math.hypot(dx, dy);
    if (speed < .09) return false;
    const tx = dx / speed, ty = dy / speed;
    let touchedGas = contact(x, y, source);
    for (const distance of [-.29, .29]) {
      const reach = radius * distance;
      touchedGas = Math.max(touchedGas, contact(x - ty * reach, y + tx * reach, source),
        contact(x + tx * reach, y + ty * reach, source));
    }
    const t = bound((touchedGas - .035) / .16, 1);
    const strength = t * t * (3 - 2 * t) * speed * reachScale * .5;
    if (!strength) return false;

    previous.set(offsets);
    const reach = radius * 1.52;
    const left = Math.max(0, Math.floor((x - reach) / cellX));
    const right = Math.min(width, Math.ceil((x + reach) / cellX));
    const top = Math.max(0, Math.floor((y - reach) / cellY));
    const bottom = Math.min(height, Math.ceil((y + reach) / cellY));
    let changed = false;
    for (let row = top; row < bottom; row++) {
      const py = (row + .5) * cellY;
      for (let col = left; col < right; col++) {
        const px = (col + .5) * cellX;
        const along = ((px - x) * tx + (py - y) * ty) / radius;
        const across = (-(px - x) * ty + (py - y) * tx) / radius;
        const longitudinal = (along - .12) / 1.37;
        const distance = longitudinal * longitudinal + across * across;
        if (distance >= 1) continue;
        // Strong core, with a soft taper to zero at the edge of the sweep.
        const weight = strength * (1 - distance) ** 5 * mask(px, py);
        if (!weight) continue;

        // One smooth brush: forward transport and lateral expansion of its wake.
        const forward = (.65 + .55 * bound((along + .24) / .75, 1)) * weight;
        const outward = across * 2.05 * (1 - .55 * bound((along + .12) / .8, 1)) * weight;
        const backX = bound(col - (tx * forward - ty * outward) / cellX, width - 1);
        const backY = bound(row - (ty * forward + tx * outward) / cellY, height - 1);
        const x0 = Math.floor(backX), y0 = Math.floor(backY);
        const x1 = Math.min(width - 1, x0 + 1), y1 = Math.min(height - 1, y0 + 1);
        const u = backX - x0, v = backY - y0;
        const a = (y0 * width + x0) * 2, b = (y0 * width + x1) * 2;
        const c = (y1 * width + x0) * 2, d = (y1 * width + x1) * 2;
        const i = (row * width + col) * 2;
        for (let channel = 0; channel < 2; channel++) {
          const prior = (previous[a + channel] * (1 - u) + previous[b + channel] * u) * (1 - v) +
            (previous[c + channel] * (1 - u) + previous[d + channel] * u) * v;
          const delta = channel === 0 ? (backX - col) * cellX : (backY - row) * cellY;
          offsets[i + channel] = Math.min(limit, Math.max(-limit, prior + delta));
        }
        changed = true;
      }
    }
    return changed;
  }

  function recover(elapsedMs: number) {
    const decay = Math.exp(-returnRate * elapsedMs / 1000);
    let moving = false;
    for (let i = 0; i < offsets.length; i++) {
      const value = offsets[i] * decay;
      offsets[i] = Math.abs(value) < .5 / encoding ? 0 : value;
      moving ||= offsets[i] !== 0;
    }
    return moving;
  }

  function render() {
    let changed = false;
    for (let row = 0; row < height; row++) {
      for (let col = 0; col < width; col++) {
        const i = (row * width + col) * 2;
        const left = col > 0 ? i - 2 : i, right = col + 1 < width ? i + 2 : i;
        const top = row > 0 ? i - width * 2 : i, bottom = row + 1 < height ? i + width * 2 : i;
        const xx = (offsets[right] - offsets[left]) / (2 * cellX);
        const xy = (offsets[bottom] - offsets[top]) / (2 * cellY);
        const yx = (offsets[right + 1] - offsets[left + 1]) / (2 * cellX);
        const yy = (offsets[bottom + 1] - offsets[top + 1]) / (2 * cellY);
        // The local area ratio redistributes density when the same gas stretches or compresses.
        const density = Math.max(.24, (1 + xx) * (1 + yy) - xy * yx);
        const x = Math.round(128 + offsets[i] * encoding);
        const y = Math.round(128 + offsets[i + 1] * encoding);
        const mass = Math.min(255, Math.round(128 * density));
        const j = i * 2;
        changed ||= image.data[j] !== x || image.data[j + 1] !== y || image.data[j + 2] !== mass;
        image.data[j] = x;
        image.data[j + 1] = y;
        image.data[j + 2] = mass;
        image.data[j + 3] = 255;
      }
    }
    return changed;
  }

  render();
  return {image, push, recover, render};
}
