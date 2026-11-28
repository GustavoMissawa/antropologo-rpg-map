import { orbitalRandom } from './orbital-noise.ts';

export const cometQuality = [.50, .66, .83, 1] as const;
export const cometSeed = 0x26838727;
export const maxCometParticles = 289;

export function cometFrame(width: number, height: number, dpr: number, quality: number) {
  const compact = width <= 640;
  const pixelBudget = compact ? 250_000 : 610_000;
  const resourceScale = Math.min(Math.max(1,dpr), 1.35, Math.sqrt(pixelBudget / (width * height)));
  const angle = compact ? .48 : .255;
  return {
    width, height, compact, aspect: width / height,
    scale: Math.min(1.35,resourceScale * (cometQuality[quality] ?? cometQuality[0])),
    head: [compact ? .75 : .732, compact ? .486 : .552] as const,
    axis: [Math.cos(angle),Math.sin(angle)] as const,
    radius: Math.min(width * .056,height * .055,32) / height,
    tail: Math.min(width * .91,height * 1.44) / height,
    particles: compact ? 136 : maxCometParticles,
  };
}

export type CometFrame = ReturnType<typeof cometFrame>;

export type CometRenderer = {
  kind: 'webgl' | 'canvas';
  resize: (frame: CometFrame) => void;
  draw: (seconds: number, light: boolean) => void;
  destroy: () => void;
};

export function cometParticles(count: number) {
  const random = orbitalRandom(cometSeed);
  const seeds = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const slot = i % 17;
    const group = slot < 9 ? 0 : slot < 13 ? 1 : slot === 13 ? 2 : 3;
    seeds.set([random(),random(),random(),group],i*4);
  }
  return seeds;
}
