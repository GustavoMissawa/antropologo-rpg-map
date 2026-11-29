import { orbitalRandom, orbitalSeed } from './orbital-noise.ts';

export const astronomicalUnitKm = 149_597_870.7;
export const earthMassesPerSun = 332_946;
export const earthRadiusKm = 6371;
const solarRadiusKm = 695_700;
const solarTemperatureK = 5772;

type Radiation = 'photosphere' | 'cooling' | 'pulsed' | 'magnetic' | 'accretion';
type Range = readonly [number, number];
type CentralProfile = {
  label: string;
  weight: number;
  colors: readonly [string, string, string];
  temperature: Range | null;
  radius: number;
  corona: number;
  glow: number;
  mass: Range;
  radiusSolar: Range | null;
  orbitAU: Range;
  radiation: Radiation;
};

// Encounter weights and map radii are artistic. Physical ranges are representative scenarios.
export const centralProfiles = {
  'sun-like': {label:'Estrela amarela',weight:25,colors:['#fff3c2','#ffbf67','#a75227'],temperature:[5200,6150],radius:54,corona:2.06,glow:.66,
    mass:[.84,1.17],radiusSolar:[.85,1.22],orbitAU:[.11,24],radiation:'photosphere'},
  'blue-white': {label:'Estrela branco-azulada',weight:14,colors:['#e8f6ff','#87b8ff','#294e99'],temperature:[9200,21600],radius:57,corona:2.28,glow:.69,
    mass:[2.2,9.2],radiusSolar:[1.7,5.4],orbitAU:[.82,99],radiation:'photosphere'},
  'red-giant': {label:'Gigante vermelha',weight:10,colors:['#ffcc89','#ee673e','#8a231f'],temperature:[3150,4550],radius:62,corona:2.04,glow:.61,
    mass:[.9,2.35],radiusSolar:[25,60],orbitAU:[.78,65],radiation:'photosphere'},
  'red-dwarf': {label:'Anã vermelha',weight:19,colors:['#ffd0a2','#d9523a','#6a2029'],temperature:[2500,3700],radius:35,corona:1.79,glow:.55,
    mass:[.105,.50],radiusSolar:[.14,.49],orbitAU:[.020,7.4],radiation:'photosphere'},
  'brown-dwarf': {label:'Anã marrom',weight:11,colors:['#e4a783','#8a4b42','#3a2334'],temperature:[820,2250],radius:34,corona:1.66,glow:.34,
    mass:[.016,.071],radiusSolar:[.082,.115],orbitAU:[.010,2.6],radiation:'cooling'},
  'white-dwarf': {label:'Anã branca',weight:10,colors:['#f7fbff','#c6dfed','#6992be'],temperature:[9000,34000],radius:24,corona:2.14,glow:.72,
    mass:[.49,1.05],radiusSolar:[.008,.016],orbitAU:[.026,12],radiation:'cooling'},
  pulsar: {label:'Pulsar',weight:5,colors:['#ecefff','#91a7f7','#494f99'],temperature:[340000,1050000],radius:18,corona:2.35,glow:.64,
    mass:[1.22,2.05],radiusSolar:[.000014,.000020],orbitAU:[.13,18],radiation:'pulsed'},
  magnetar: {label:'Magnetar',weight:3,colors:['#f7eaff','#d68be7','#6b3e91'],temperature:[1200000,4800000],radius:21,corona:2.22,glow:.63,
    mass:[1.25,2.1],radiusSolar:[.000014,.000019],orbitAU:[.19,23],radiation:'magnetic'},
  'black-hole': {label:'Buraco negro',weight:3,colors:['#fff0cc','#f4a46e','#73354d'],temperature:null,radius:34.5,corona:2.48,glow:.52,
    mass:[5,16],radiusSolar:null,orbitAU:[.32,36],radiation:'accretion'},
} as const satisfies Record<string, CentralProfile>;

export type CentralArchetype = keyof typeof centralProfiles;
const kinds = Object.keys(centralProfiles) as CentralArchetype[];
const totalWeight = kinds.reduce((sum, kind) => sum + centralProfiles[kind].weight, 0);

export function describeCentralObject(seed: number) {
  const random = orbitalRandom(orbitalSeed(seed ^ 0xa5c138db));
  let roll = random() * totalWeight;
  const archetype = kinds.find(kind => (roll -= centralProfiles[kind].weight) < 0) ?? 'sun-like';
  const {radius, temperature} = centralProfiles[archetype];
  const mapRadius = radius * (.96 + .08 * random());
  return {
    archetype,
    mapRadius,
    temperatureK: temperature ? Math.round(between(temperature,random())) : null,
    axis: -37 + random() * 74,
  };
}

export type CentralObject = ReturnType<typeof describeCentralObject>;

const between = ([low, high]: Range, t: number) => low + (high - low) * t;

export function estimateStar(central: CentralObject, seed: number) {
  const profile = centralProfiles[central.archetype];
  const {radiation} = profile;
  const {temperatureK} = central;
  const random = orbitalRandom(seed);
  const mass = random();
  const massSolar = between(profile.mass,mass);
  const radiusFactor = central.archetype === 'white-dwarf' ? 1 - mass : .72 * mass + .28 * random();
  const radiusKm = profile.radiusSolar ? solarRadiusKm * between(profile.radiusSolar,radiusFactor) : 2.953 * massSolar;
  const thermal = radiation === 'photosphere' || radiation === 'cooling';
  const luminositySolar = thermal && temperatureK !== null
    ? (radiusKm / solarRadiusKm) ** 2 * (temperatureK / solarTemperatureK) ** 4 : null;
  // A rough irradiation proxy, not a reconstruction of the primordial disk.
  const frostLineAU = luminositySolar === null ? null : 2.7 * Math.sqrt(luminositySolar);
  const min = Math.max(profile.orbitAU[0],2.5 * radiusKm / astronomicalUnitKm);
  const max = Math.max(profile.orbitAU[1],1.65 * (frostLineAU ?? 0));
  return {massSolar,radiusKm,temperatureK,radiation,luminositySolar,frostLineAU,orbitRangeAU:[min,max] as const};
}

export type StellarProperties = ReturnType<typeof estimateStar>;

/** Two-body approximation in AU, solar masses and Earth years. */
export function keplerYears(distanceAU: number, massSolar: number) {
  return Math.sqrt(distanceAU ** 3 / massSolar);
}
