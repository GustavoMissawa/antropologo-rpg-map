import { ORBITAL_DISK_TILT_DEGREES } from './orbital-flow.ts';
import { clampUnit, smoothUnit } from './orbital-noise.ts';
import { systemDestination, type ApproachFrame } from './system-approach.ts';
import type { SpacePoint } from './orbital-system.ts';

export type GalacticFlightTarget = 'system' | 'pdfs';
export const pdfFlightSeed = 'orbital-workspace/pdf-library';

export type WorldPoint = [number, number, number];
export type GalaxyBounds = {left: number; top: number; width: number; height: number};

export type GalacticCamera = {
  anchor: WorldPoint;
  relativeEye: WorldPoint;
  right: WorldPoint;
  up: WorldPoint;
  forward: WorldPoint;
  principal: SpacePoint;
  focal: number;
  depth: number;
};

const homeDepth = 4.6;
export const galacticDiskRotation = {base: .014, shear: .012, core: .12} as const;

export function galacticDiskAngle(radiusSquared: number, seconds: number) {
  const {base, shear, core} = galacticDiskRotation;
  return seconds * (base + shear / (core + radiusSquared));
}
const magnifications = {system: 42_000, pdfs: 220} as const;
const tilt = ORBITAL_DISK_TILT_DEGREES * Math.PI / 180;
export const diskRight: WorldPoint = [Math.cos(tilt), -Math.sin(tilt), 0];
export const diskFront: WorldPoint = [-Math.sin(tilt) * .74, -Math.cos(tilt) * .74, Math.sqrt(1 - .74 ** 2)];
const dot = (a: WorldPoint, b: WorldPoint) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export function ramp(start: number, end: number, time: number) {
  return smoothUnit(clampUnit((time - start) / (end - start)));
}

export function diskPoint(x: number, y: number, z: number): WorldPoint {
  return [diskRight[0] * x + diskFront[0] * y, diskRight[1] * x + diskFront[1] * y, diskFront[2] * y + z];
}

export function galacticDuration(target: GalacticFlightTarget, returning: boolean) {
  return target === 'system' ? (returning ? 7200 : 8000) : (returning ? 3400 : 4100);
}

/** Intersect the ray through the existing lower-arc address with the tilted disk. */
export function galacticDestination(bookId: string): WorldPoint {
  const address = systemDestination(bookId);
  const x = 2 * (address.x - .5);
  const y = 2 * (.5 - address.y);
  const depth = homeDepth / (1 + (-x * Math.sin(tilt) - y * Math.cos(tilt)) * diskFront[2] / (.74 * homeDepth));
  return [x * depth / homeDepth, y * depth / homeDepth, homeDepth - depth];
}

export function galacticCamera(bounds: GalaxyBounds, anchor: WorldPoint, landing: SpacePoint, progress: number,
    target: GalacticFlightTarget = 'system'): GalacticCamera {
  const time = clampUnit(progress);
  const center = {x: bounds.left + bounds.width * .5, y: bounds.top + bounds.height * .5};
  const focal = Math.max(1, bounds.width * .5 * homeDepth);
  const sourceDepth = homeDepth - anchor[2];
  const source = {x: center.x + anchor[0] * focal / sourceDepth, y: center.y - anchor[1] * focal / sourceDepth};
  const isPdf = target === 'pdfs';
  const sweep = isPdf ? ramp(.06, .89, time) : ramp(.10, .88, time);
  const principal = {x: center.x + (landing.x - center.x) * sweep, y: center.y + (landing.y - center.y) * sweep};
  const focus = {x: source.x + (landing.x - source.x) * sweep, y: source.y + (landing.y - source.y) * sweep};
  const logDistance = isPdf
    ? (1.72 * ramp(.04, .36, time) + 5.48 * ramp(.12, .75, time) + 3.45 * ramp(.55, 1, time)) / 10.65
    : (ramp(.02, .27, time) + 3.1 * ramp(.11, .63, time) + 1.85 * ramp(.55, .79, time) + 4.70 * ramp(.75, .982, time)) / 10.65;
  const depth = time === 1 ? sourceDepth / magnifications[target] : sourceDepth * magnifications[target] ** -logDistance;
  const drift = Math.sin(Math.PI * time) ** 2;
  const yaw = -.105 * drift;
  const pitch = .064 * drift;
  const right: WorldPoint = [Math.cos(yaw), 0, Math.sin(yaw)];
  const up: WorldPoint = [-Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), Math.cos(yaw) * Math.sin(pitch)];
  const forward: WorldPoint = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
  const x = (focus.x - principal.x) * depth / focal;
  const y = (focus.y - principal.y) * depth / focal;
  // Subtract the large world-space origin on the CPU, before uploading local volumes.
  const relativeEye: WorldPoint = [
    -forward[0] * depth - right[0] * x + up[0] * y,
    -forward[1] * depth - right[1] * x + up[1] * y,
    -forward[2] * depth - right[2] * x + up[2] * y,
  ];
  return {anchor, relativeEye, right, up, forward, principal, focal, depth};
}

/** Put the far end of the return path on the exact lens held by the workspace. */
export function alignGalacticArrival(camera: GalacticCamera, planned: GalacticCamera,
    settled: GalacticCamera, progress: number): GalacticCamera {
  if (progress >= 1) return settled;
  const align = ramp(.82, 1, progress);
  if (align === 0) return camera;
  const relativeEye: WorldPoint = [
    camera.relativeEye[0] + (settled.relativeEye[0] - planned.relativeEye[0]) * align,
    camera.relativeEye[1] + (settled.relativeEye[1] - planned.relativeEye[1]) * align,
    camera.relativeEye[2] + (settled.relativeEye[2] - planned.relativeEye[2]) * align,
  ];
  return {...camera, relativeEye,
    principal: {x: camera.principal.x + (settled.principal.x - planned.principal.x) * align,
      y: camera.principal.y + (settled.principal.y - planned.principal.y) * align},
    focal: camera.focal * (settled.focal / planned.focal) ** align,
    depth: camera.depth * (settled.depth / planned.depth) ** align,
  };
}

export function cameraEye(camera: GalacticCamera): WorldPoint {
  return [
    camera.anchor[0] + camera.relativeEye[0],
    camera.anchor[1] + camera.relativeEye[1],
    camera.anchor[2] + camera.relativeEye[2],
  ];
}

export function projectWorld(camera: GalacticCamera, point: WorldPoint, local = false) {
  const origin = local ? camera.relativeEye : cameraEye(camera);
  const offset: WorldPoint = [point[0] - origin[0], point[1] - origin[1], point[2] - origin[2]];
  const depth = dot(offset, camera.forward);
  const scale = camera.focal / depth;
  return {x: camera.principal.x + dot(offset, camera.right) * scale,
    y: camera.principal.y - dot(offset, camera.up) * scale, depth, scale};
}

export function galacticArrival(progress: number, camera: GalacticCamera, target: GalacticFlightTarget = 'system'): ApproachFrame {
  const time = clampUnit(progress);
  const pdf = target === 'pdfs';
  const zoom = (homeDepth - camera.anchor[2]) / (magnifications[target] * camera.depth);
  return {
    complete: time === 1, distance: 1 - camera.depth / (homeDepth - camera.anchor[2]), speed: 0,
    departureZoom: 1, departureSweep: pdf ? ramp(.06, .89, time) : ramp(.10, .88, time), departureDisk: 1,
    departureUi: 1 - ramp(0, .115, time), departureSky: pdf ? 1 - ramp(.58, .95, time) : 1 - ramp(.926, .999, time),
    particles: 0, beacon: (1 - ramp(.036, .126, time)) * .88,
    arrivalZoom: time === 1 ? 1 : Math.min(1, zoom), arrivalBearing: 0,
    arrivalStar: ramp(.778, .866, time), arrivalPlanets: ramp(.877, .974, time),
    arrivalTracks: ramp(.902, .98, time), arrivalSky: pdf ? ramp(.46, .87, time) : ramp(.935, 1, time),
    arrivalLabels: ramp(.963, 1, time), arrivalUi: pdf ? ramp(.86, .99, time) : ramp(.954, 1, time),
  };
}
