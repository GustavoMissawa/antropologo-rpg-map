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
      if (Math.abs(dx) < .001 && Math.abs(dy) < .001) continue;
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
    }
  }
}

export type GalaxyLiquidFrame = {bookId: string; field: ImageData | null};

// A backward map over the original gas buffer. Composing each push with the
// previous map transports the cloud without blurring the buffer repeatedly.
export function createNebulaFlow(viewWidth: number, viewHeight: number,
    makeImage = (width: number, height: number) => new ImageData(width, height)) {
  const step = Math.max(7, viewWidth / 168, viewHeight / 128);
  const width = Math.ceil(viewWidth / step), height = Math.ceil(viewHeight / step);
  const cellX = viewWidth / width, cellY = viewHeight / height;
  const image = makeImage(width, height);
  const offsets = new Float32Array(width * height * 2);
  const previous = new Float32Array(offsets.length);
  const limit = 96, encoding = 255 / liquidRefractionScale;
  const radius = Math.max(96, Math.min(162, viewWidth * .155));
  for (let i = 0; i < image.data.length; i += 4) {
    image.data[i] = image.data[i + 1] = 128;
    image.data[i + 3] = 255;
  }

  function push(x: number, y: number, dx: number, dy: number, mask: (x: number, y: number) => number) {
    if (Math.abs(dx) + Math.abs(dy) < .04) return;
    previous.set(offsets);
    const left = Math.max(0, Math.floor((x - radius) / cellX));
    const right = Math.min(width, Math.ceil((x + radius) / cellX));
    const top = Math.max(0, Math.floor((y - radius) / cellY));
    const bottom = Math.min(height, Math.ceil((y + radius) / cellY));
    for (let row = top; row < bottom; row++) {
      const py = (row + .5) * cellY;
      for (let col = left; col < right; col++) {
        const px = (col + .5) * cellX;
        const squared = ((px - x) ** 2 + (py - y) ** 2) / (radius * radius);
        if (squared >= 1) continue;
        const weight = (1 - squared) ** 2 * mask(px, py);
        if (weight === 0) continue;
        const backX = Math.min(width - 1, Math.max(0, col - dx * weight / cellX));
        const backY = Math.min(height - 1, Math.max(0, row - dy * weight / cellY));
        const x0 = Math.floor(backX), y0 = Math.floor(backY);
        const x1 = Math.min(width - 1, x0 + 1), y1 = Math.min(height - 1, y0 + 1);
        const u = backX - x0, v = backY - y0;
        const a = (y0 * width + x0) * 2, b = (y0 * width + x1) * 2;
        const c = (y1 * width + x0) * 2, d = (y1 * width + x1) * 2;
        const i = (row * width + col) * 2;
        for (let channel = 0; channel < 2; channel++) {
          const prior = (previous[a + channel] * (1 - u) + previous[b + channel] * u) * (1 - v) +
            (previous[c + channel] * (1 - u) + previous[d + channel] * u) * v;
          const delta = (channel === 0 ? dx : dy) * weight;
          const offset = Math.min(limit, Math.max(-limit, prior - delta));
          offsets[i + channel] = offset;
          image.data[i * 2 + channel] = 128 + offset * encoding;
        }
      }
    }
  }

  return {image, push};
}
