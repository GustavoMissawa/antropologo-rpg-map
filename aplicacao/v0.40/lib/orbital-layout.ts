import { clampUnit, orbitalRandom, orbitalSeed } from './orbital-noise.ts';
import { pointOnOrbit, type CelestialOrbit, type OrbitalMoon, type OrbitalPlanet, type OrbitalPrimary, type SpacePoint } from './orbital-system.ts';

export const solarOrbit = { x: 450, y: 256 };
export const lunarOrbit = { x: 148, y: 106 };
export const planetMapLimit = 10;
export const moonMapLimit = 8;

type MapOrbit = CelestialOrbit & { eccentricity: number; radiansPerSecond: number };

export type MapBody<T extends OrbitalPlanet | OrbitalMoon = OrbitalPlanet | OrbitalMoon> = {
  body: T;
  orbit: MapOrbit;
  radius: number;
  footprint: number;
};

export function starMapRadius(star: OrbitalPrimary) {
  return star.central.mapRadius;
}

const tau = Math.PI * 2;

/** Space the displayed tracks while retaining each body's physical radius and seed separately. */
export function arrangeOrbitTracks<T extends OrbitalPlanet | OrbitalMoon>(
  bodies: T[], kind: 'solar' | 'lunar',
): MapBody<T>[] {
  const lunar = kind === 'lunar';
  const plane = lunar ? lunarOrbit : solarOrbit;
  const [sourceInner, sourceOuter, inner, outer] = lunar ? [.32, .96, .60, .96] : [.28, .94, .42, .92];
  const sorted = [...bodies].sort((a,b) => a.orbit.radius - b.orbit.radius || (a.id < b.id ? -1 : 1));
  const placed: MapBody<T>[] = [];
  const centers: Array<SpacePoint & {footprint: number}> = [];
  for (const [i, body] of sorted.entries()) {
    const natural = clampUnit((body.orbit.radius - sourceInner) / (sourceOuter - sourceInner));
    const rank = sorted.length === 1 ? .47 : i / (sorted.length - 1);
    const radius = inner + (outer - inner) * (.36 * natural + .64 * rank);
    const size = lunar ? 4.5 + 3 * clampUnit((body.appearance.size - .20) / .16)
      : 12 + 11 * clampUnit((body.appearance.size - .54) / .50);
    const footprint = body.appearance.rings ? size * 1.86 : size;
    const physics = body.physics;
    const radiansPerSecond = 'periodYears' in physics
      ? Math.max(.0015, Math.min(.013, .006 * physics.periodYears ** -.22))
      : Math.max(.007, Math.min(.023, .014 * ((physics.periodDays ?? 12) / 12) ** -.21));
    const orbit = {radius, angle:body.orbit.angle, eccentricity:physics.eccentricity * .72, radiansPerSecond};
    let center = orbitPosition(orbit,plane,0);
    let best = -Infinity;
    // Start the bodies with room around their silhouettes, including the rings.
    for (let step = 0; step < 60; step++) {
      const shift = Math.ceil(step / 2) * tau / 60 * (step % 2 ? 1 : -1);
      const candidate = body.orbit.angle + shift;
      const point = orbitPosition({...orbit,angle:candidate},plane,0);
      let clearance = Infinity;
      for (const neighbor of centers) {
        clearance = Math.min(clearance, Math.hypot(point.x - neighbor.x, point.y - neighbor.y)
          - footprint - neighbor.footprint);
      }
      if (clearance > best) {
        orbit.angle = candidate;
        center = point;
        best = clearance;
      }
      if (clearance >= (lunar ? 9 : 13)) break;
    }
    centers.push({...center,footprint});
    placed.push({body, orbit, radius:size, footprint});
  }
  return placed;
}

type Annulus = {inner: number; outer: number};

function freeAnnuli(blocked: Annulus[], inner: number, outer: number) {
  const gaps: Annulus[] = [];
  let cursor = inner;
  for (const band of blocked.sort((a,b) => a.inner-b.inner)) {
    if (band.inner >= outer) break;
    if (band.inner > cursor) gaps.push({inner:cursor,outer:band.inner});
    cursor = Math.max(cursor,band.outer);
  }
  if (cursor < outer) gaps.push({inner:cursor,outer});
  return gaps;
}

/** Only retain a belt where there is room in both the physical and the displayed system. */
export function asteroidBelt(star: OrbitalPrimary, planets: MapBody<OrbitalPlanet>[], allPlanets: OrbitalPlanet[]) {
  const random = orbitalRandom(orbitalSeed(star.seed ^ 0x2f65a7dc));
  const {frostLineAU,orbitRangeAU} = star.physics;
  if (planets.length < 2 || random() >= (frostLineAU === null ? .18 : .42)) return null;
  const [minAU,maxAU] = orbitRangeAU;
  const innerAU = minAU * (frostLineAU === null ? 1.15 : .76);
  const outerAU = maxAU * 1.46;
  const lightRadius = star.central.mapRadius * (star.central.archetype === 'black-hole' ? 1.93 : 1.54);
  const innerMap = Math.max(.24,(lightRadius+8)/solarOrbit.y);
  const outerMap = .995;
  const physicalGaps = freeAnnuli(allPlanets.map(({physics:p}) => {
    const margin = Math.max(p.distanceAU * .018,p.hillRadiusAU * 1.25);
    return {inner:p.distanceAU*(1-p.eccentricity)-margin,outer:p.distanceAU*(1+p.eccentricity)+margin};
  }),innerAU,outerAU);
  const visualGaps = freeAnnuli(planets.map(({orbit,footprint}) => {
    const margin = (footprint + 5) / solarOrbit.y;
    return {inner:orbit.radius*(1-orbit.eccentricity)-margin,outer:orbit.radius*(1+orbit.eccentricity)+margin};
  }),innerMap,outerMap);
  const anchors = [
    {distance:Math.log(Math.min(innerAU,minAU*.98)),radius:innerMap},
    ...planets.map(({body,orbit})=>({distance:Math.log(body.physics.distanceAU),radius:orbit.radius})),
    {distance:Math.log(outerAU),radius:outerMap},
  ];
  const translate = (value: number, from: 'distance' | 'radius', to: 'distance' | 'radius') => {
    const index = anchors.findIndex((anchor,i) => i > 0 && anchor[from] >= value);
    const last = index < 0 ? anchors.length-1 : index;
    const a = anchors[last-1], b = anchors[last];
    return a[to] + (b[to]-a[to]) * clampUnit((value-a[from]) / (b[from]-a[from]));
  };
  const iceTarget = frostLineAU ?? Math.sqrt(minAU * maxAU);
  let best: (Annulus & {distanceAU: number; score: number}) | null = null;
  for (const band of physicalGaps) {
    const low = translate(Math.log(band.inner),'distance','radius');
    const high = translate(Math.log(band.outer),'distance','radius');
    for (const gap of visualGaps) {
      const inner = Math.max(low,gap.inner), outer = Math.min(high,gap.outer);
      if (outer-inner < .027) continue;
      const distanceAU = Math.exp(translate((inner+outer)/2,'radius','distance'));
      const score = Math.abs(Math.log(distanceAU/iceTarget)) - 4 * (outer-inner);
      if (!best || score < best.score) best = {inner,outer,distanceAU,score};
    }
  }
  if (!best) return null;
  const middle = (best.inner+best.outer)/2;
  const thickness = Math.min(.060,(best.outer-best.inner)*.77);
  const phase = random()*tau;
  const particles: Array<SpacePoint & {size: number; tone: number}> = [];
  for (let i=0;i<148;i++) {
    const angle = (i+random())*tau/148;
    const density = .50 + .24 * Math.cos(angle*3+phase) + .18 * Math.cos(angle*5-phase*.37);
    if (random() > density) continue;
    const radius = middle + ((random()+random())*.5-.5)*thickness;
    const size = .68 + 1.72*random()**2.1;
    const point = pointOnOrbit({radius,angle});
    particles.push({x:point.x*solarOrbit.x,y:point.y*solarOrbit.y,size,tone:Math.floor(random()*3)});
  }
  return {inner:best.inner,outer:best.outer,distanceAU:best.distanceAU,
    icy:frostLineAU !== null && best.distanceAU > frostLineAU,particles};
}

export function orbitTrack(orbit: MapOrbit, plane: SpacePoint) {
  const rx = orbit.radius * plane.x;
  const ry = orbit.radius * plane.y * Math.sqrt(1 - orbit.eccentricity ** 2);
  return {cx:-rx * orbit.eccentricity,rx,ry};
}

export function orbitPosition({radius,angle,radiansPerSecond,eccentricity}: MapOrbit, plane: SpacePoint, seconds: number) {
  const mean = angle + seconds * radiansPerSecond;
  // One Newton step is sufficient at these small eccentricities.
  const anomaly = mean + eccentricity * Math.sin(mean) / (1 - eccentricity * Math.cos(mean));
  const rx = radius * plane.x, ry = radius * plane.y * Math.sqrt(1 - eccentricity ** 2);
  return {x:rx*(Math.cos(anomaly)-eccentricity),y:ry*Math.sin(anomaly)};
}

export function mapFrame(width: number, height: number, top: number, bottom: number) {
  const inset = Math.max(14, width * .04);
  const available = Math.max(1, height - top - bottom);
  return {
    center: {x: width / 2, y: top + available / 2},
    bounds: {left: inset, right: width - inset, top, bottom: height - bottom},
    scale: Math.min(Math.max(1,width - 2 * inset) / 954, available / 574),
  };
}

type Frame = ReturnType<typeof mapFrame>;
export type ProjectedBody = SpacePoint & {radius: number};

/** Pick a nearby anchor with room for the entire label at screen scale. */
export function placeMapLabel(body: ProjectedBody, width: number, bounds: Frame['bounds'],
  others: ProjectedBody[], labels: {x: number; y: number; width: number}[]) {
  if (width > bounds.right - bounds.left) return null;
  const x = Math.max(bounds.left + width / 2, Math.min(bounds.right - width / 2, body.x));
  for (const y of [body.y + body.radius + 8, body.y - body.radius - 23]) {
    if (y < bounds.top || y + 16 > bounds.bottom) continue;
    if (others.some(other =>
      Math.abs(x - other.x) < width / 2 + other.radius + 4 &&
      y < other.y + other.radius + 4 && y + 16 > other.y - other.radius - 4)) continue;
    if (labels.some(label => Math.abs(x - label.x) < (width + label.width) / 2 + 9 && Math.abs(y - label.y) < 18)) continue;
    return {x,y,width};
  }
  return null;
}
