import { clampUnit, createOrbitalNoise, orbitalRandom, smoothUnit } from './orbital-noise.ts';
import type { Surface } from './planetary-architecture.ts';

const turn = Math.PI * 2;
const fixed = (value: number) => value.toFixed(1);
const xy = (x: number, y: number) => `${fixed(x)} ${fixed(y)}`;
type Tone = 'light' | 'base' | 'shade' | 'accent' | 'cloud';
export type SurfaceMark = {d: string; tone: Tone; opacity: number; width?: number};

/** A coherent contour. Adjacent samples share the same noise instead of spiking independently. */
export function orbitalPatch(x: number, y: number, width: number, height: number,
  phase: number, noise: ReturnType<typeof createOrbitalNoise>) {
  const points = Array.from({length: 9}, (_, i) => {
    const angle = i * turn / 9;
    const sx = Math.cos(angle), sy = Math.sin(angle);
    const scale = .62 + .72 * noise(phase + sx * 1.28, phase * .37 + sy * 1.28);
    return {x:x + sx * width * scale,y:y + sy * height * scale};
  });
  const segment = (point: typeof points[number], next: typeof points[number]) =>
    xy((point.x + next.x) / 2, (point.y + next.y) / 2);
  return 'M' + segment(points[8], points[0]) + points.map((point, i) =>
    'Q' + xy(point.x,point.y) + ' ' + segment(point, points[(i + 1) % points.length])).join('') + 'Z';
}

const sampleCount = 29;
const fieldSize = sampleCount ** 2;
const gridStep = 216 / (sampleCount - 1);
const terrainCacheLimit = 44;

/** Trace closed isocontours over a projected sphere. Each grid edge has a shared vertex. */
function contours(field: Float32Array, level: number) {
  const links = new Uint16Array(fieldSize * 4);
  const join = (a: number, b: number) => {
    links[2*a + Number(links[2*a] !== 0)] = b + 1;
    links[2*b + Number(links[2*b] !== 0)] = a + 1;
  };
  for (let y = 0; y < sampleCount-1; y++) {
    for (let x = 0; x < sampleCount-1; x++) {
      const i = y*sampleCount+x;
      const top = field[i], right = field[i+1], bottom = field[i+sampleCount+1], left = field[i+sampleCount];
      const tl = top >= level, tr = right >= level, br = bottom >= level, bl = left >= level;
      let first = -1, second = -1, third = -1;
      if (tl !== tr) first = i;
      if (tr !== br) {
        if (first < 0) first = fieldSize+i+1;
        else second = fieldSize+i+1;
      }
      if (bl !== br) {
        if (first < 0) first = i+sampleCount;
        else if (second < 0) second = i+sampleCount;
        else third = i+sampleCount;
      }
      if (tl !== bl) {
        const edge = fieldSize+i;
        if (third >= 0) {
          // Resolve a saddle using the cell's center so narrow channels connect coherently.
          if (tl === ((top + right + bottom + left) * .25 >= level)) {
            join(first,second);
            join(third,edge);
          } else {
            join(first,edge);
            join(second,third);
          }
          continue;
        }
        second = edge;
      }
      if (second >= 0) join(first,second);
    }
  }
  const vertex = (edge: number) => {
    const vertical = edge >= fieldSize;
    const i = edge % fieldSize;
    const t = (level - field[i]) / (field[i+(vertical ? sampleCount : 1)] - field[i]);
    return {x:(i%sampleCount+(vertical ? 0 : t))*gridStep-108,
      y:(Math.floor(i/sampleCount)+(vertical ? t : 0))*gridStep-108};
  };
  const paths: string[] = [];
  for (let i=0; i<links.length/2; i++) {
    if (!links[2*i]) continue;
    const loop: ReturnType<typeof vertex>[] = [];
    let edge = i, previous = -1;
    do {
      loop.push(vertex(edge));
      const a = links[2*edge]-1, b = links[2*edge+1]-1;
      links[2*edge] = 0;
      const next = a === previous ? b : a;
      previous = edge;
      edge = next;
    } while (edge !== i);
    // Keep turns and omit nearly straight spans that disappear at the map's highest zoom.
    const outline = [loop[0]];
    for (let j=1; j<loop.length; j++) {
      const a = outline[outline.length-1], b = loop[j], c = loop[(j+1)%loop.length];
      const dx = c.x-a.x, dy = c.y-a.y;
      if (Math.abs(dx*(b.y-a.y)-dy*(b.x-a.x)) > 2.4*Math.hypot(dx,dy) || (dx===0 && dy===0)) outline.push(b);
    }
    if (outline.length < 3) continue;
    const midpoint = (a: typeof loop[number], b: typeof loop[number]) => xy((a.x+b.x)*.5,(a.y+b.y)*.5);
    paths.push('M'+midpoint(outline[outline.length-1],outline[0])+outline.map((point,j)=>
      'Q'+xy(point.x,point.y)+' '+midpoint(point,outline[(j+1)%outline.length])).join('')+'Z');
  }
  return paths.join('');
}

function craterMarks(seed: number, amount: number, moon: boolean): SurfaceMark[] {
  const random = orbitalRandom(seed);
  let floors = '', shade = '', rims = '';
  for (let i=0; i<amount; i++) {
    const angle = random() * turn, distance = Math.sqrt(random()) * 91;
    const x = Math.cos(angle)*distance, y = Math.sin(angle)*distance;
    const radius = 2.6 + random() ** 1.8 * (moon ? 15 : 12) + (moon && i === 0 ? 10 : 0);
    const depth = Math.sqrt(1-(distance/100)**2);
    const minor = radius * (.28 + .72 * depth);
    const rotation = (angle + Math.PI/2) * 180 / Math.PI;
    const dx = -radius*Math.sin(angle), dy = radius*Math.cos(angle);
    const ellipse = `${fixed(radius)} ${fixed(minor)} ${fixed(rotation)} 0`;
    const a = xy(x-dx,y-dy), b = xy(x+dx,y+dy);
    floors += `M${a}A${ellipse} 1 ${b}A${ellipse} 1 ${a}Z`;
    shade += `M${a}A${ellipse} 1 ${b}`;
    rims += `M${b}A${ellipse} 1 ${a}`;
  }
  return [
    {d:floors,tone:'shade',opacity:.39},
    {d:shade,tone:'shade',opacity:.61,width:2.4},
    {d:rims,tone:'light',opacity:.46,width:1.4},
  ];
}

function sampleSurface(seed: number, type: Surface, storm: boolean, cloudCover: number) {
  const random = orbitalRandom(seed ^ 0x768d05a1);
  const noise = createOrbitalNoise(seed ^ 0x28a41c23);
  const terrain = new Float32Array(fieldSize).fill(-2);
  const pattern = new Float32Array(fieldSize).fill(-2);
  const highlights = new Float32Array(fieldSize).fill(-2);
  const clouds = new Float32Array(fieldSize).fill(-2);
  const frequency = 2.5 + random()*1.5;
  const phase = random() * turn;
  const stormX = -.35 + random()*.7, stormY = -.38 + random()*.76;
  const giant = type==='ice-giant' || type==='gas-giant';
  const bands = type==='ice-giant' ? 5.6 : 7.8;
  for (let row=1; row<sampleCount-1; row++) {
    const y = (row*gridStep-108)/100;
    for (let col=1; col<sampleCount-1; col++) {
      const x = (col*gridStep-108)/100;
      const index = row*sampleCount+col;
      const depth = Math.sqrt(Math.max(0,1-x*x-y*y));
      const u = (x + .25*(1-depth)) * frequency;
      const v = (y - .18*(1-depth)) * frequency;
      const swirl = noise(u*.9 + 6.3,v*.9 - 7.1)-.5;
      const ridge = noise(u*2.1 - 1.1,v*2.1 + 9.7);
      const micro = noise(u*5.2 + 7.5,v*5.7 - 4.2);
      const crust = .61*noise(u+swirl*.85,v+(ridge-.5)*.67) + .28*ridge + .11*micro;
      if (giant) {
        const sx = (x-stormX)/.29, sy = (y-stormY)/.12;
        const distance = Math.hypot(sx,sy);
        const eye = storm ? smoothUnit(1 - distance*.59) : 0;
        const zonal = (y*(.90+.10*depth)+swirl*.26+(ridge-.5)*.055) * bands * Math.PI;
        terrain[index] = .5+.5*Math.sin(zonal+phase*.9 + 2.4*eye);
        pattern[index] = .5+.5*Math.sin(zonal*1.69 + 3*ridge + phase);
        highlights[index] = eye * (.55 + .45*Math.sin(Math.atan2(sy,sx) + distance*6 + phase));
      } else {
        terrain[index] = crust;
        if (type==='icy') {
          pattern[index] = Math.abs(y)*.71 + crust*.47 + swirl*.15;
          highlights[index] = (1-smoothUnit(Math.abs(ridge-.53)*13))*smoothUnit((crust-.33)*4);
        } else if (type==='volcanic') {
          pattern[index] = (1-smoothUnit(Math.abs(ridge-.48)*9))*smoothUnit((crust-.39)*5);
          highlights[index] = (1-smoothUnit(Math.abs(ridge-.48)*21))*smoothUnit((crust-.49)*4);
        } else if (type==='desert') {
          const dunes = .5+.5*Math.sin(v*9.5 + phase + 7*swirl + 2*ridge);
          pattern[index] = dunes * smoothUnit((crust-.32)*3.5);
          highlights[index] = crust*.72 + micro*.28;
        } else {
          pattern[index] = crust*.74 + micro*.26;
          highlights[index] = crust*.49 + micro*.51;
        }
      }
      if (cloudCover > 0 && !giant) {
        clouds[index] = .68*noise(u*.57 + depth*.25 + 14,v*1.3 + 3.5 + swirl*.8) + .32*noise(u*1.6+3.2,v*2.6-3.1);
      }
    }
  }
  return {terrain,pattern,highlights,clouds};
}

const terrainCache = new Map<string, SurfaceMark[]>();

export function globeTexture(seed: number, type: Surface, moon: boolean,
  cratering: number, storm: boolean, detail: boolean, cloudCover = 0): SurfaceMark[] {
  const key = [seed,type,moon,cratering,storm,detail,cloudCover].join('/');
  let texture = terrainCache.get(key);
  if (!texture) {
    const {terrain,pattern,highlights,clouds} = sampleSurface(seed,type,storm,cloudCover);
    const marks: SurfaceMark[] = [];
    const add = (field: Float32Array, level: number, tone: Tone, opacity: number) => {
      const d = contours(field,level);
      if (d) marks.push({d,tone,opacity});
    };
    switch (type) {
      case 'oceanic':
        add(terrain,.43,'light',.29);
        add(terrain,.49,'accent',.94);
        add(terrain,.60,'shade',.32);
        if (detail) add(highlights,.69,'cloud',.47);
        break;
      case 'volcanic':
        add(terrain,.45,'shade',.68);
        if (detail) add(pattern,.21,'accent',.33);
        add(pattern,.43,'accent',.64);
        if (detail) add(highlights,.29,'light',.74);
        break;
      case 'icy':
        add(terrain,.46,'light',.36);
        add(pattern,.73,'accent',.72);
        add(highlights,.49,'shade',.38);
        if (detail) add(pattern,.84,'cloud',.42);
        break;
      case 'desert':
        add(terrain,.45,'shade',.27);
        add(terrain,.58,'light',.43);
        if (detail) add(pattern,.62,'light',.19);
        if (detail) add(highlights,.64,'accent',.29);
        break;
      case 'gas-giant':
      case 'ice-giant':
        add(terrain,.43,'light',type==='ice-giant'?.33:.54);
        add(terrain,.73,'shade',.34);
        if (detail) add(pattern,.69,'light',.24);
        if (storm) add(highlights,.29,'accent',.49);
        if (detail) add(pattern,.86,'shade',.20);
        break;
      case 'rocky':
        add(terrain,.42,'shade',moon?.48:.37);
        add(terrain,.58,'light',.47);
        if (detail) add(highlights,.66,'light',.27);
        break;
    }
    if (cratering>0) marks.push(...craterMarks(seed ^ 0x6d6cea33,
      Math.ceil(cratering * (moon ? (detail?17:9) : (detail?12:6))),moon));
    if (cloudCover>.11) add(clouds,.77-.22*cloudCover,'cloud',.22+.46*cloudCover);
    if (cloudCover>.24 && detail) add(clouds,.72,'cloud',.24);
    texture = marks;
    if (terrainCache.size >= terrainCacheLimit) terrainCache.delete(terrainCache.keys().next().value!);
  } else {
    terrainCache.delete(key);
  }
  terrainCache.set(key,texture);
  return texture;
}
