import { clampUnit, orbitalRandom, smoothUnit } from './orbital-noise.ts';
import { astronomicalUnitKm, earthMassesPerSun, earthRadiusKm, keplerYears, type StellarProperties } from './orbital-astronomy.ts';

export const planetOrbitBounds = { inner: .28, outer: .94 } as const;
export const planetaryArchitectures = ['ordered', 'anti-ordered', 'mixed', 'similar'] as const;
export type PlanetaryArchitecture = typeof planetaryArchitectures[number];
export type Surface = 'rocky' | 'desert' | 'oceanic' | 'volcanic' | 'icy' | 'gas-giant' | 'ice-giant';
type SolidSurface = Exclude<Surface, 'gas-giant' | 'ice-giant'>;
export type Atmosphere = 'none' | 'thin' | 'dense';
export type Rings = 'ice' | 'dust' | null;

type SurfaceProperties<T extends Surface> = {
  massEarth: number;
  radiusEarth: number;
  densityGcm3: number;
  temperatureK: number | null;
  albedo: number;
  surface: T;
  atmosphere: Atmosphere;
  cloudCover: number;
  cratering: number;
};

export type PlanetaryProperties = SurfaceProperties<Surface> & {
  distanceAU: number;
  insolationEarth: number | null;
  periodYears: number;
  eccentricity: number;
  hillRadiusAU: number;
  rings: Rings;
  storm: boolean;
};

export type LunarProperties = SurfaceProperties<SolidSurface> & {
  distanceKm: number | null;
  periodDays: number | null;
  eccentricity: number;
};

type MassProfile = {
  kind: PlanetaryArchitecture;
  baseline: number;
  span: number;
  waves: number;
  direction: number;
};

export function createMassProfile(seed: number): MassProfile {
  const random = orbitalRandom(seed);
  return {
    kind: planetaryArchitectures[Math.floor(random() * planetaryArchitectures.length)],
    baseline: random(),
    span: random(),
    waves: 2 + Math.floor(random() * 2),
    direction: random() < .5 ? -1 : 1,
  };
}

function planetMass(profile: MassProfile, position: number, variation: number) {
  const baseline = profile.baseline;
  if (profile.kind === 'similar') return 10 ** (-.28 + 1.08 * baseline + .083 * variation);
  if (profile.kind === 'mixed') {
    const wave = Math.cos(2 * Math.PI * profile.waves * (position - .5));
    return 10 ** (.68 + .52 * baseline + profile.direction * wave * (1.05 + .39 * profile.span) + .48 * variation);
  }
  const direction = profile.kind === 'ordered' ? position : 1 - position;
  return 10 ** (-.72 + .27 * baseline + (3.2 + .47 * profile.span) * direction + .32 * variation);
}

function equilibriumTemperature(insolation: number, albedo: number) {
  return 278.3 * (insolation * (1 - albedo)) ** .25;
}

function planetSurface(mass: number, irradiation: number | null, beyondIce: number,
  volatile: number, geology: number, envelopeRoll: number, radiation: StellarProperties['radiation']): Surface {
  const envelope = smoothUnit(Math.log(mass / 6) / Math.log(52 / 6));
  const giantChance = envelope * (.32 + .47 * beyondIce + .19 * volatile);
  // Massive bodies can retain a thick envelope inside the frost line as well.
  if (mass >= 52 || envelopeRoll < giantChance) {
    if (mass >= 65 || (mass >= 19 && volatile > .62 - .26 * beyondIce)) return 'gas-giant';
    return 'ice-giant';
  }
  if (irradiation === null) {
    const activity = radiation === 'magnetic' ? .90 : radiation === 'accretion' ? .94 : .97;
    if (geology > activity && beyondIce < .45) return 'volcanic';
    return volatile > .77 - .36 * beyondIce ? 'icy' : 'rocky';
  }
  if (irradiation > 490 && geology > (irradiation > 850 ? .23 : .67)) return 'volcanic';
  if (irradiation < 227 && volatile > .30 - .18 * beyondIce) return 'icy';
  if (irradiation >= 233 && irradiation <= 330 && volatile > .62 && mass > .46 && geology > .35) return 'oceanic';
  if ((irradiation > 264 && (volatile < .55 || irradiation > 356)) ||
      (irradiation > 206 && volatile < .23 && geology > .38)) return 'desert';
  return 'rocky';
}

const material = {
  rocky: { density: 3.8, spread: 2.4, albedo: .10, reflectance: .22 },
  desert: { density: 3.35, spread: 2.1, albedo: .23, reflectance: .22 },
  oceanic: { density: 2.65, spread: 1.55, albedo: .18, reflectance: .16 },
  volcanic: { density: 3.45, spread: 1.85, albedo: .07, reflectance: .17 },
  icy: { density: 1.4, spread: 1.95, albedo: .34, reflectance: .32 },
  'gas-giant': { density: .53, spread: .51, albedo: .19, reflectance: .35 },
  'ice-giant': { density: 1.24, spread: 1.08, albedo: .24, reflectance: .28 },
} satisfies Record<Surface, {density: number; spread: number; albedo: number; reflectance: number}>;

function describeSurface<T extends Surface>(surface: T, massEarth: number, geology: number, frost: number,
  air: Atmosphere, insolation: number | null, moisture: number): SurfaceProperties<T> {
  const gas = surface === 'gas-giant';
  const ground = material[surface];
  const compression = gas ? Math.min(3.5, massEarth * .0025) : 1 + Math.max(0, Math.log10(massEarth)) * .25;
  const densityGcm3 = (ground.density + ground.spread * geology) * (gas ? 1 : compression) + (gas ? compression : 0);
  const radiusEarth = Math.cbrt(massEarth * 5.514 / densityGcm3);
  const albedo = ground.albedo + ground.reflectance * frost;
  const giant = gas || surface === 'ice-giant';
  return {
    massEarth, radiusEarth, densityGcm3, albedo, surface, atmosphere: air,
    temperatureK: insolation === null ? null : equilibriumTemperature(insolation,albedo),
    cloudCover: giant || air==='none' ? 0 : moisture * (air==='dense' ? .78 : .25),
    cratering: air === 'none' || (air === 'thin' && surface !== 'oceanic')
      ? (surface === 'volcanic' ? .38 : .56) + frost * .35 : 0,
  };
}

export function estimatePlanet(profile: MassProfile, star: StellarProperties, orbitRadius: number, seed: number): PlanetaryProperties {
  const random = orbitalRandom(seed);
  const position = clampUnit((orbitRadius - planetOrbitBounds.inner) / (planetOrbitBounds.outer - planetOrbitBounds.inner));
  const [inner,outer] = star.orbitRangeAU;
  const distanceAU = inner * (outer / inner) ** position;
  const candidateMass = planetMass(profile,position,2 * random() - 1);
  const massLimit = Math.min(3_800,.035 * star.massSolar * earthMassesPerSun);
  const massEarth = candidateMass / Math.hypot(1,candidateMass / massLimit);
  const volatile = random(), geology = random(), frost = random();
  const ringRoll = random(), stormRoll = random();
  const insolationEarth = star.luminositySolar === null ? null : star.luminositySolar / distanceAU ** 2;
  const irradiation = insolationEarth === null ? null : equilibriumTemperature(insolationEarth,.24);
  const beyondIce = star.frostLineAU === null ? position
    : smoothUnit(.5 + Math.log(distanceAU / star.frostLineAU));
  const surface = planetSurface(massEarth,irradiation,beyondIce,volatile,geology,random(),star.radiation);
  const giant = surface === 'gas-giant' || surface === 'ice-giant';
  const retention = irradiation === null ? massEarth * (.14 + .34 * position)
    : massEarth / (Math.max(100,irradiation) / 300) ** .65;
  const atmosphere = giant || surface === 'oceanic' || (retention > .91 && volatile > .43) ? 'dense'
    : retention > .28 && volatile > .18 ? 'thin' : 'none';
  const rings = ringRoll < (giant ? .34 + .19 * beyondIce : .04)
    ? (irradiation !== null && irradiation < 168 ? 'ice' : 'dust') : null;
  const eccentricity = .007 + random() ** 1.6 * (irradiation === null ? .047 : .081);
  const systemMass = star.massSolar + massEarth / earthMassesPerSun;
  return {
    ...describeSurface(surface,massEarth,geology,frost,atmosphere,insolationEarth,volatile),
    distanceAU,insolationEarth,eccentricity,rings,storm: giant && stormRoll < .65,
    periodYears:keplerYears(distanceAU,systemMass),
    hillRadiusAU:distanceAU * (1 - eccentricity) * Math.cbrt(massEarth / (3 * star.massSolar * earthMassesPerSun)),
  };
}

export function estimateMoon(planet: PlanetaryProperties, orbitRadius: number,
  seed: number): LunarProperties {
  const random = orbitalRandom(seed);
  const rock = random(), geology = random(), frost = random();
  const massEarth = Math.min(.046, planet.massEarth * .022) * (.012 + .988 * random() ** 2.8);
  const local = clampUnit((orbitRadius - .32) / .64);
  const eccentricity = .003 + .051 * random() ** 2;
  const temperature = planet.temperatureK;
  const tidal = planet.massEarth > 12 && local < .26 && geology > .76;
  const surface: SolidSurface = tidal || (temperature !== null && temperature > 540 && geology > .73) ? 'volcanic'
    : (temperature === null ? planet.surface==='icy' : temperature < 241) && rock < .64 ? 'icy' : 'rocky';
  const ground = describeSurface(surface,massEarth,geology,frost,'none',planet.insolationEarth,0);
  const parentRadiusKm = earthRadiusKm * planet.radiusEarth;
  // Reserve the fluid Roche limit at periapsis and a conservative fraction of Hill at apoapsis.
  const roche = 2.44 * Math.cbrt(planet.densityGcm3 / ground.densityGcm3);
  const inner = parentRadiusKm * Math.max(3,roche) / (1 - eccentricity);
  const outer = Math.min(parentRadiusKm * 65, .40 * planet.hillRadiusAU * astronomicalUnitKm) / (1 + eccentricity);
  const distanceKm = outer > inner ? inner * (outer / inner) ** local : null;
  return {
    ...ground,distanceKm,eccentricity,
    periodDays:distanceKm === null ? null
      : 365.25 * keplerYears(distanceKm / astronomicalUnitKm,(planet.massEarth + massEarth) / earthMassesPerSun),
  };
}
