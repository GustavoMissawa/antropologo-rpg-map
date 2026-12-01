import { clampUnit, orbitalRandom, smoothUnit } from './orbital-noise.ts';
import { ORBITAL_DISK_SCALE, ORBITAL_DISK_TILT_DEGREES } from './orbital-flow.ts';
import { celestialSeed, type SpacePoint } from './orbital-system.ts';

/** Disk-local address below the shadow, projected through the Home's disk plane. */
export function systemDestination(bookId: string): SpacePoint {
  const random = orbitalRandom(celestialSeed(bookId, 'home-flight-destination'));
  const angle = .37 + 1.27 * random();
  const radius = (.61 + .19 * random()) * ORBITAL_DISK_SCALE;
  const tilt = ORBITAL_DISK_TILT_DEGREES * Math.PI / 180;
  const x = radius * Math.cos(angle), y = radius * Math.sin(angle) * .74;
  return {x: .5 + x * Math.cos(tilt) - y * Math.sin(tilt), y: .5 + x * Math.sin(tilt) + y * Math.cos(tilt)};
}

export function approachFocus(source: SpacePoint, destination: SpacePoint, sweep: number): SpacePoint {
  return {x: source.x + (destination.x - source.x) * sweep, y: source.y + (destination.y - source.y) * sweep};
}

/** Translation that keeps the addressed disk point on the focus as the disk scales. */
export function departureOffset(source: SpacePoint, center: SpacePoint, focus: SpacePoint, zoom: number): SpacePoint {
  return {x: focus.x - center.x - (source.x - center.x) * zoom,
    y: focus.y - center.y - (source.y - center.y) * zoom};
}

export function systemApproachDuration(compact: boolean, reduced: boolean) {
  return reduced ? 180 : compact ? 3800 : 4250;
}

/** Integrate a smooth takeoff and braking profile. All scene layers use this clock. */
export function systemApproachAt(progress: number, reduced = false) {
  const time = clampUnit(progress);
  const complete = time === 1;
  const ramp = (start: number, end: number) => smoothUnit((time - start) / (end - start));
  const distance = time - Math.sin(2 * Math.PI * time) / (2 * Math.PI);
  const speed = complete ? 0 : Math.sin(Math.PI * time) ** 2;
  const approach = reduced ? 1 : ramp(.36, 1);
  const reveal = reduced ? 1 : ramp(.36, .57);
  return {
    complete,
    distance,
    speed,
    departureZoom: reduced ? 1 : 1 / (1 - .71 * smoothUnit(distance / .35)),
    departureSweep: reduced ? 0 : smoothUnit(distance / .55),
    departureDisk: 1 - ramp(.35, .52),
    departureSky: reduced ? 1 - ramp(0, .95) : 1 - ramp(.36, .63),
    departureUi: reduced ? 1 - ramp(0, .95) : 1 - ramp(0, .19),
    particles: reduced ? 0 : ramp(.11, .34) * (1 - ramp(.69, .98)),
    beacon: reduced ? 0 : (.76 + .24 * ramp(0, .14)) * (1 - ramp(.45, .63)),
    arrivalZoom: .035 + .965 * approach ** 1.4,
    arrivalBearing: (1 - approach) ** 2,
    arrivalStar: reveal,
    arrivalPlanets: reduced ? 1 : ramp(.52, .77),
    arrivalTracks: reduced ? 1 : ramp(.68, .92),
    arrivalSky: reduced ? 1 : ramp(.50, .89),
    arrivalLabels: reduced ? 1 : ramp(.82, .98),
    arrivalUi: reduced ? ramp(.25, 1) : ramp(.90, 1),
  };
}

export type ApproachFrame = ReturnType<typeof systemApproachAt>;

/** The planetarium paints its own bodies on the same frames as the departure sky. */
export type SystemApproach = {
  bookId: string;
  active: boolean;
  frame: ApproachFrame;
  focus?: SpacePoint;
  landingPoint?: () => SpacePoint;
  paintSystem?: (seconds: number) => void;
  resumeSystem?: () => void;
};
