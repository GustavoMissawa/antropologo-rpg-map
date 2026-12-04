export const liquidRefractionScale = 52;
export const liquidReflectionScale = .22;
export const liquidReflection = [.76, .87, 1] as const;

export function refractGas(source: ImageData, output: ImageData, field: ImageData, width: number, height: number) {
  const {width: w, height: h, data: gas} = source;
  const {width: fw, height: fh, data: offsets} = field;
  const target = output.data;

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
      const glint = rg(a + 2, b + 2, c + 2, d + 2) / 255;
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
      if (glint > 0) {
        const baseAlpha = target[index + 3] * (1 - glint);
        const glintAlpha = 255 * glint;
        const alpha = baseAlpha + glintAlpha;
        for (let k = 0; k < 3; k++) target[index + k] =
          (target[index + k] * baseAlpha + liquidReflection[k] * 255 * glintAlpha) / alpha;
        target[index + 3] = alpha;
      }
    }
  }
}
