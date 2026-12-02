import { orbitalRandom } from './orbital-noise.ts';
import { ramp, type GalaxyBounds } from './galactic-flight.ts';

export const cometQuality = [.50, .66, .83, 1] as const;
export const cometSeed = 0x26838727;
export const maxCometParticles = 289;
export const cometSky = {
  farZ: 2.84, nearZ: 1.56, separation: .46,
  speed: .026, speedDepth: .046, speedNear: .018,
  drift: .44, driftDepth: .36,
  spreadX: 3.28, spreadY: 3.02, edge: .14,
} as const;

export const cometSkyFade = {top: .17, bottom: .62} as const;

export function cometSkyOpacity(y: number) {
  return ramp(0,cometSkyFade.top,y) * (1 - ramp(cometSkyFade.bottom,1,y));
}

export const cometStarlight = {
  radius: 1.20, depthRadius: .54, highlight: 1.80,
  opacity: .46, brightness: .55, depthOpacity: .08, distanceOpacity: .81,
} as const;

export const cometVents = [[.39,.57],[.63,-.28]] as const;

export function cometFrame(width: number, height: number, dpr: number, quality: number) {
  const compact = width <= 640;
  const portrait = Math.max(0, Math.min(1,(1.02-width/height)/.34));
  // The flight and the nucleus use the original framing. Only the raster
  // extends below it so the descending outflow has room to dissipate.
  const drawHeight = height + Math.ceil(Math.min(height * .32,width * .24));
  const pixelBudget = compact ? 250_000 : 610_000;
  const resourceScale = Math.min(Math.max(1,dpr), 1.35, Math.sqrt(pixelBudget / (width * drawHeight)));
  const angle = compact ? .38 + portrait*.085 : .255;
  return {
    width, height, drawHeight, compact, aspect: width / height,
    scale: Math.min(1.35,resourceScale * (cometQuality[quality] ?? cometQuality[0])),
    head: [compact ? .75 : .732, compact ? .50 - portrait*.014 : .552] as const,
    axis: [Math.cos(angle),Math.sin(angle)] as const,
    radius: Math.min(width * .056,height * .055,32) / height,
    tail: Math.min(width * .91,height * 1.44) / height,
    particles: compact ? 136 : maxCometParticles,
  };
}

export function cometScreenHead(bounds: GalaxyBounds) {
  const {head} = cometFrame(bounds.width, bounds.height, 1, 0);
  return {x: bounds.left + bounds.width * head[0], y: bounds.top + bounds.height * (1 - head[1])};
}

/** The acquisition light gives way to the existing comet at the projected flight focus. */
export function cometPursuitAt(progress: number) {
  const reach = ramp(.54, .82, progress);
  return {
    glow: ramp(.40, .53, progress) * (1 - ramp(.79, .91, progress)),
    glowScale: .52 + 1.02 * ramp(.52, .82, progress),
    wakeLength: .32 + .68 * reach,
    reveal: ramp(.66, .87, progress),
    cometScale: .12 + .88 * ramp(.61, 1, progress),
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
