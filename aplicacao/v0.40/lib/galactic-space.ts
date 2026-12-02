import { diskPoint } from './galactic-flight.ts';
import { orbitalRandom, orbitalSeed } from './orbital-noise.ts';
import { celestialSeed } from './orbital-system.ts';
import { stellarBrightness } from './stellar-light.ts';

export { galaxyColors } from './stellar-light.ts';

export const particleStride = 8;

export const galaxyTiers = [
  {stars: 5400, gas: 142, dust: 320, disk: 4800, local: 2370, localGas: 56, dpr: 1.5, gasScale: .58},
  {stars: 3350, gas: 96, dust: 180, disk: 2800, local: 1600, localGas: 38, dpr: 1.1, gasScale: .48},
  {stars: 1850, gas: 64, dust: 100, disk: 1560, local: 1030, localGas: 24, dpr: 1, gasScale: .39},
] as const;

export type GalaxyGeometry = {stars: Float32Array; halo: Float32Array; gas: Float32Array; dust: Float32Array; disk: Float32Array; diskMist: Float32Array};
export type GalaxyRegion = {radius: number; stars: Float32Array; gas: Float32Array};

const galaxyCache = new Map<number, GalaxyGeometry>();
const regionCache = new Map<string, GalaxyRegion[]>();
const TAU = Math.PI * 2;

function remember<K, V>(cache: Map<K, V>, key: K, value: V, max: number) {
  if (cache.size === max) {
    const oldest = cache.keys().next();
    if (!oldest.done) cache.delete(oldest.value);
  }
  cache.set(key, value);
  return value;
}

function randomOffset(random: () => number) {
  return random() + random() + random() - 1.5;
}

export function galacticGeometry(seed: number): GalaxyGeometry {
  const cached = galaxyCache.get(seed);
  if (cached) return cached;
  const random = orbitalRandom(orbitalSeed(seed ^ 0x721f4169));
  const rotation = TAU * random();
  const arms = Array.from({length: 4}, (_, i) => ({
    angle: i * TAU / 4 + rotation + randomOffset(random) * .22,
    pitch: 1.21 + random() * .59, tone: [0, 1, 2, 4][i],
    flare: .8 + .34 * random(), phase: random() * TAU,
  }));
  const {stars: starCount, gas: gasCount, dust: dustCount, disk: diskCount} = galaxyTiers[0];
  const clusters = Array.from({length: gasCount + dustCount}, (_, i) => {
    const arm = arms[i % arms.length];
    const r = .47 + 5.5 * random() ** 1.35;
    const patch = .6 + .4 * Math.sin(r * 3.75 + arm.phase) ** 2;
    const angle = arm.angle + arm.pitch * Math.log(r + .19) + randomOffset(random) * .22;
    const x = r * Math.cos(angle), y = r * Math.sin(angle);
    return {x, y, z: randomOffset(random) * (.32 + .085 * r), radius: r, patch, arm};
  });
  const stars = new Float32Array(starCount * particleStride);
  for (let i = 0; i < starCount; i++) {
    const cluster = clusters[(i * 97) % clusters.length];
    const form = random();
    let x = cluster.x, y = cluster.y, z = cluster.z;
    if (form < .21) {
      const angle = TAU * random(), r = 1.27 * random() ** 1.65;
      x = r * Math.cos(angle);
      y = r * Math.sin(angle);
      z = randomOffset(random) * (.48 + .36 * r);
    } else if (form > .89) {
      const angle = TAU * random(), r = 8.6 * Math.sqrt(random());
      x = r * Math.cos(angle);
      y = r * Math.sin(angle);
      z = 4.6 * randomOffset(random) - 2.4;
    } else {
      const width = (.15 + .094 * cluster.radius) * cluster.arm.flare;
      x += randomOffset(random) * width;
      y += randomOffset(random) * width;
      z += randomOffset(random) * width * .88;
    }
    const bright = stellarBrightness(random());
    stars.set([...diskPoint(x, y, z), .00105 + bright * .00355,
      form < .21 ? 4 : random() > .64 ? cluster.arm.tone : 5, .29 + bright * .69, random(), 1], i * particleStride);
  }
  const gas = new Float32Array(gasCount * particleStride);
  for (let i = 0; i < gasCount; i++) {
    const {x, y, z, radius, patch, arm} = clusters[i];
    const size = (.24 + .18 * radius + .58 * random() ** 1.35) * arm.flare;
    gas.set([...diskPoint(x, y, z), size, arm.tone, (.08 + .16 * random()) * patch, random(), .47 + .49 * random()], i * particleStride);
  }
  const dust = new Float32Array(dustCount * particleStride);
  for (let i = 0; i < dustCount; i++) {
    const {x, y, z, radius, patch} = clusters[gasCount + i];
    dust.set([...diskPoint(x * 1.06, y * 1.06, z + .065), .12 + .055 * radius + .22 * random(),
      6, (.032 + .074 * random()) * patch, random(), .36 + .45 * random()], i * particleStride);
  }
  const disk = new Float32Array(diskCount * particleStride);
  for (let i = 0; i < diskCount; i++) {
    const angle = TAU * random();
    const lane = random();
    const radius = .247 + .685 * lane ** 1.63 + randomOffset(random) * .026;
    const bias = .43 + .57 * Math.sin(angle * 2 + radius * 18.8) ** 2;
    const size = .0011 + .0044 * random() ** 2;
    disk.set([...diskPoint(radius * Math.cos(angle), radius * Math.sin(angle), randomOffset(random) * (.013 + .046 * lane)),
      size, lane < .19 ? 4 : random() < .18 ? 0 : 3, (.12 + .57 * random()) * bias, random(), .61], i * particleStride);
  }
  const diskMist = new Float32Array(192 * particleStride);
  for (let i = 0; i < 192; i++) {
    const angle = TAU * (i % 48) / 48 + randomOffset(random) * .11;
    const lane = Math.floor(i / 48);
    const radius = [.245, .362, .54, .74][lane] + randomOffset(random) * .07;
    diskMist.set([...diskPoint(radius * Math.cos(angle), radius * Math.sin(angle), randomOffset(random) * .021),
      [.064, .12, .14, .16][lane], lane < 2 ? 4 : i % 6 === 0 ? 0 : 3,
      [.36, .27, .21, .095][lane] * (.42 + random() * .58), random(), .51], i * particleStride);
  }
  const halo = new Float32Array(2000 * particleStride);
  for (let i = 0; i < halo.length / particleStride; i++) {
    const angle = TAU * random(), radius = 5.6 * Math.sqrt(random());
    const bright = stellarBrightness(random());
    halo.set([radius * Math.cos(angle), radius * Math.sin(angle) * .75, -2.65 - 8 * random(),
      .0016 + .0108 * bright, i % 5 === 0 ? 4 : i % 4 === 0 ? 0 : 5,
      .25 + .69 * bright, random(), 1], i * particleStride);
  }
  return remember(galaxyCache, seed, {stars, halo, gas, dust, disk, diskMist}, 2);
}

export function galacticRegions(seed: number, book: string): GalaxyRegion[] {
  const key = seed + ':' + book;
  const cached = regionCache.get(key);
  if (cached) return cached;
  // The innermost volume remains in view at the system's final magnification.
  const regions = [.76, .094, .011, .00122, .00024].map((radius, index) => {
    const random = orbitalRandom(celestialSeed(key, 'galactic-volume-' + index));
    const {local, localGas} = galaxyTiers[0];
    const stars = new Float32Array(local * particleStride);
    const gas = new Float32Array(localGas * particleStride);
    const phase = random() * TAU;
    // Leave a clear channel along the main approach. Offset wisps and stars occupy the same region.
    function sample() {
      const z = radius * (2.9 * random() - 1.94);
      const angle = TAU * random() + phase;
      const lobe = .78 + .42 * Math.sin(angle * 2 + phase + z / radius);
      const r = radius * (.038 + 1.62 * random() ** 1.60) * lobe;
      return [r * Math.cos(angle), r * Math.sin(angle), z];
    }
    for (let i = 0; i < local; i++) {
      const bright = random() ** 3;
      stars.set([...sample(), radius * (.0010 + .0037 * bright), [0, 1, 2, 4, 5][i % 5],
        .32 + .68 * bright, random(), 1], i * particleStride);
    }
    for (let i = 0; i < localGas; i++) {
      gas.set([...sample(), radius * (.10 + .34 * random() ** 1.25), [0, 1, 2, 4][(i + index) % 4],
        .14 + .17 * random(), random(), .51 + .44 * random()], i * particleStride);
    }
    return {radius, stars, gas};
  });
  return remember(regionCache, key, regions, 3);
}
