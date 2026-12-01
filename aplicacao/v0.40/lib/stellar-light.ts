import { clampUnit, smoothUnit } from './orbital-noise.ts';

export const galaxyColors = [[.53, .68, .97], [.42, .73, .97], [.69, .49, .84],
  [.98, .56, .32], [.97, .76, .55], [.89, .91, 1], [.09, .07, .15]] as const;

const lightTint = [.25, .30, .52];
const lightRetention = .43;
const temperatureBands = [.17, .29, .39, .44, .58];
const falloff = {core: 7.9, halo: 3.1, edge: .57};

export function stellarBrightness(sample: number) {
  return sample ** 4;
}

export function stellarTone(sample: number) {
  const band = temperatureBands.findIndex(limit => sample < limit);
  return band < 0 ? temperatureBands.length : band;
}

export function stellarChannels(tone: number, light: boolean) {
  return galaxyColors[tone].map((value, i) => (light ? value * lightRetention + lightTint[i] * .57 : value) * 255);
}

export function stellarCssColor(tone: number, light: boolean) {
  return `rgb(${stellarChannels(tone, light).map(Math.round).join(',')})`;
}

export function stellarFalloff(radiusSquared: number) {
  const {core, halo, edge} = falloff;
  return (Math.exp(-core * radiusSquared) * .88 + Math.exp(-halo * radiusSquared) * .21) *
    (1 - smoothUnit(clampUnit((radiusSquared - edge) / (1 - edge))));
}

export const stellarFalloffGLSL = `
float stellarFalloff(float r2) {
  return (exp(-${falloff.core}*r2)*.88+exp(-${falloff.halo}*r2)*.21)*(1.-smoothstep(${falloff.edge},1.,r2));
}
`;

const tintVector = `vec3(${lightTint.join(',')})`;
export const stellarLightGLSL = `
vec3 stellarLight(vec3 color, float light) {
  return mix(color,mix(${tintVector},color,${lightRetention}),light);
}
`;

const glslColor = (tone: number) => `vec3(${galaxyColors[tone].map(value => value.toFixed(3)).join(',')})`;
export const stellarTemperatureGLSL = `
vec3 stellarTemperature(float sampleValue) {
  ${temperatureBands.map((limit, i) => `if (sampleValue < ${limit}) return ${glslColor(i)};`).join('\n  ')}
  return ${glslColor(temperatureBands.length)};
}
`;

const pulse = {center: .91, amplitude: .09, base: .57, spread: .73, phase: 2 * Math.PI};

export function stellarTwinkle(seconds: number, seed: number) {
  return pulse.center + pulse.amplitude * Math.sin(seconds * (pulse.base + pulse.spread * seed) + seed * pulse.phase);
}

export const stellarTwinkleGLSL = `
float stellarTwinkle(float seconds, float phase) {
  return ${pulse.center}+${pulse.amplitude}*sin(seconds*(${pulse.base}+${pulse.spread}*phase)+phase*${pulse.phase});
}
`;

const spriteCaches = new WeakMap<Document, Map<number, HTMLCanvasElement>>();

/** Home and the comet use the same small, antialiased point-light stamps. */
export function stellarSprites(owner: Document) {
  let cache = spriteCaches.get(owner);
  if (!cache) {
    cache = new Map();
    spriteCaches.set(owner, cache);
  }
  const stamps = cache;
  return (tone: number, light: boolean) => {
    const key = tone * 2 + Number(light);
    const cached = stamps.get(key);
    if (cached) return cached;

    const canvas = owner.createElement('canvas');
    const size = 16;
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const pixels = ctx.createImageData(size, size);
    const rgb = stellarChannels(tone, light);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const px = (x + .5) / size * 2 - 1, py = (y + .5) / size * 2 - 1;
      const i = 4 * (y * size + x);
      pixels.data[i] = rgb[0];
      pixels.data[i + 1] = rgb[1];
      pixels.data[i + 2] = rgb[2];
      pixels.data[i + 3] = 255 * stellarFalloff(px * px + py * py);
    }
    ctx.putImageData(pixels, 0, 0);
    stamps.set(key, canvas);
    return canvas;
  };
}
