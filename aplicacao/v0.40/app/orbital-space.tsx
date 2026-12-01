'use client';

import { useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { orbitalRandom } from '../lib/orbital-noise';
import type { OrbitalPlanet, OrbitalMoon, OrbitalFlight } from '../lib/orbital-system';
import { globeTexture } from '../lib/orbital-texture';
import { stellarBrightness, stellarCssColor, stellarTone } from '../lib/stellar-light';

export function SpaceStars({seed, amount, near}: {seed: number; amount: number; near: boolean}) {
  const groups = useMemo(() => {
    const random = orbitalRandom(seed);
    const paints = new Map<number, {path: string; tone: number; size: number; alpha: number; phase: number}>();
    for (let i = 0; i < amount; i++) {
      const x = (random() * 1000).toFixed(2), y = (random() * 300).toFixed(2);
      const bright = stellarBrightness(random());
      const tone = stellarTone(random());
      const size = bright > .55 ? 2 : bright > .12 ? 1 : 0;
      const phase = size > 0 && near ? 1 + i % 3 : 0;
      const key = tone + size * 6 + phase * 18;
      let paint = paints.get(key);
      if (!paint) {
        paint = {path: '', tone, phase,
          size: near ? [1.21, 1.86, 2.66][size] : [.94, 1.37, 1.93][size],
          alpha: [.44, .67, .93][size]};
        paints.set(key, paint);
      }
      paint.path += `M${x} ${y}h.01`;
    }
    return [...paints];
  }, [seed, amount, near]);
  return <g fill="none" strokeLinecap="round">
    {groups.map(([key, {path, tone, size, alpha, phase}]) =>
      <path key={key} className="orbital-stellar-ink" data-stellar-pulse={phase || undefined} d={path}
        strokeWidth={size} strokeOpacity={alpha} vectorEffect="non-scaling-stroke"
        style={{'--stellar-dark': stellarCssColor(tone, false), '--stellar-light': stellarCssColor(tone, true)} as CSSProperties}/>)}
  </g>;
}

export function CelestialGlobe({body, x, y, radius, detail = false}: {
  body: OrbitalPlanet | OrbitalMoon; x: number; y: number; radius: number; detail?: boolean;
}) {
  const id = useId();
  const {type, light, base, shade, tilt, rings, atmosphere, cratering, storm, cloudCover} = body.appearance;
  const moon = 'planetId' in body;
  const texture = useMemo(() => globeTexture(body.seed,type,moon,cratering,storm,detail,cloudCover),
    [body.seed,type,moon,cratering,storm,detail,cloudCover]);
  const accent = type==='oceanic' ? '#789882' : type==='volcanic' ? '#f88139'
    : type==='icy' ? '#e6f7fa' : type==='gas-giant' ? '#df956a' : light;
  const tones = {light,base,shade,accent,cloud:'#edf5fb'};
  const ringBands = useMemo(() => {
    if (!rings) return [];
    const random = orbitalRandom(body.seed ^ 0x17b92ce3);
    const openness = .19 + .16 * random();
    return [119,127,136,154,163,174].map((length,i) => ({
      x:length + random()*2.8, y:length*openness + random()*2.3,
      width: (i === 2 ? 8 : 2.4) + (rings==='ice' ? 4.1 : 1.9)*random(),
      ink:i % 2 === 0 ? (rings==='ice' ? '#d8e8eb' : base) : light,
      opacity:.47+.38*random(),
    }));
  },[body.seed,rings,light,base]);
  const atmosphereOpacity = atmosphere === 'dense' ? .58 : .30;
  return <g transform={`translate(${x} ${y}) scale(${radius / 100})`} data-globe-surface={type}>
    <defs>
      <clipPath id={id + '-disc'}><circle r="100"/></clipPath>
      <radialGradient id={id + '-ground'} r=".54">
        <stop stopColor={base}/>
        <stop offset=".70" stopColor={base}/>
        <stop offset="1" stopColor={shade}/>
      </radialGradient>
      <linearGradient id={id + '-terminator'} gradientUnits="userSpaceOnUse" x1="-100" x2="100">
        <stop stopColor={light} stopOpacity=".42"/>
        <stop offset=".26" stopColor={light} stopOpacity=".16"/>
        <stop offset=".53" stopColor={base} stopOpacity="0"/>
        <stop offset=".73" stopColor={shade} stopOpacity=".60"/>
        <stop offset="1" stopColor={shade} stopOpacity=".94"/>
      </linearGradient>
      {atmosphere!=='none'&&<radialGradient id={id+'-air'}>
        <stop offset=".81" stopColor={base} stopOpacity="0"/>
        <stop offset=".91" stopColor={light} stopOpacity={atmosphereOpacity}/>
        <stop offset="1" stopColor={base} stopOpacity="0"/>
      </radialGradient>}
    </defs>
    {!!ringBands.length&&<g transform={`rotate(${tilt})`} fill="none" data-globe-rings={rings}>
      {ringBands.map(band=><ellipse key={band.x} rx={band.x} ry={band.y}
        stroke={band.ink} strokeWidth={band.width} opacity={band.opacity*.67}/>)}
    </g>}
    {atmosphere!=='none'&&<circle r={atmosphere==='dense'?113:107} fill={`url(#${id}-air)`}/>}
    <circle r="100" fill={`url(#${id}-ground)`}/>
    <g clipPath={`url(#${id}-disc)`}>
      <g transform={`rotate(${tilt})`}>
        {texture.map(({d,tone,opacity,width},i)=><path key={i} d={d} opacity={opacity} fillRule="evenodd"
          fill={width?'none':tones[tone]} stroke={width?tones[tone]:undefined} strokeWidth={width}
          strokeLinejoin="round" strokeLinecap="round"/>)}
      </g>
      <g data-globe-lighting="">
        <circle r="100" fill={`url(#${id}-terminator)`}/>
        <path d="M-68 69A97 97 0 0 1 -68 -69" fill="none" stroke={light}
          strokeWidth={atmosphere==='dense'?3.2:moon?2.7:1.5} strokeOpacity={atmosphere==='none'?.28:atmosphereOpacity}/>
      </g>
    </g>
    {!!ringBands.length&&<g transform={`rotate(${tilt})`} fill="none">
      {ringBands.map(band=><path key={band.x} d={`M-${band.x} 0A${band.x} ${band.y} 0 0 0 ${band.x} 0`}
        stroke={band.ink} strokeWidth={band.width} opacity={band.opacity}/>)}
    </g>}
  </g>;
}

const easeOut = 'cubic-bezier(.23, 1, .32, 1)';

/** Only scenery is animated. The resolved route and both sets of controls are available immediately. */
export function OrbitalSpace({flight, departure, children, className = ''}: {
  flight: OrbitalFlight | null; departure?: ReactNode; children: ReactNode; className?: string;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const camera = useRef<HTMLDivElement>(null);
  const outgoing = useRef<HTMLDivElement>(null);
  const streaks = useRef<HTMLDivElement>(null);
  const [settled, setSettled] = useState<OrbitalFlight | null>(null);
  const activeFlight = flight && flight !== settled ? flight : null;
  useLayoutEffect(() => {
    const flight = activeFlight;
    const root = frame.current, layer = camera.current;
    if (!flight || !root || !layer?.animate) return;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    if (motion.matches || document.hidden) {
      setSettled(flight);
      return;
    }
    const small = matchMedia('(max-width: 640px)').matches;
    const direction = flight.direction;
    const previous = outgoing.current;
    const animations: Animation[] = [];
    const duration = flight.kind === 'jump' ? (small ? 510 : 690) : flight.kind === 'orbit' ? 420 : 310;
    if (flight.kind === 'jump') {
      if (previous) animations.push(previous.animate([
        {transform: 'scale(1)', opacity: 1},
        {transform: `translateX(${direction * 5}%) scale(.62)`, opacity: .32, offset: .28, easing: easeOut},
        {transform: `translateX(${direction * 13}%) scale(.5)`, opacity: 0, offset: .48},
        {opacity: 0},
      ], {duration, fill: 'both'}));
      if (streaks.current) animations.push(streaks.current.animate([
        {transform: 'scaleX(.9)', opacity: 0},
        {transform: `translateX(${direction * 12}%) scaleX(2.35)`, opacity: .72, offset: .42},
        {transform: `translateX(${direction * 26}%) scaleX(1.24)`, opacity: 0},
      ], {duration}));
      animations.push(layer.animate([
        {transform: `translateX(${-direction * 9}%) scale(.59)`, opacity: 0},
        {transform: `translateX(${-direction * 5}%) scale(.71)`, opacity: .16, offset: .45, easing: easeOut},
        {transform: 'none', opacity: 1},
      ], {duration}));
    } else {
      const arc = flight.kind === 'orbit';
      const width = small ? (arc ? 8 : 24) : (arc ? 12 : 35);
      const height = arc ? 18 : 10;
      if (previous) animations.push(previous.animate([
        {transform: 'none', opacity: 1},
        {transform: `translateX(${-direction * (arc ? 4 : 13)}%)`, opacity: 0},
      ], {duration: duration * .72, easing: easeOut}));
      animations.push(layer.animate(flight.frames.map(({x,y}, i) => ({
        transform: `translate(${x * width}%, ${y * height}%)`,
        opacity: i === 0 && previous ? .2 : 1,
      })), {duration, easing: easeOut}));
    }
    root.dataset.flight = flight.kind;
    function stop() {
      animations.forEach(animation => animation.cancel());
      if (root) delete root.dataset.flight;
    }
    function finish() { stop(); setSettled(flight); }
    function visibility() { if (document.hidden) finish(); }
    function preference() { if (motion.matches) finish(); }
    const main = animations[animations.length - 1];
    main.onfinish = finish;
    motion.addEventListener('change', preference);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      main.onfinish = null;
      stop();
      motion.removeEventListener('change', preference);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [activeFlight]);

  return <div ref={frame} className={`orbital-space ${className}`} aria-hidden="true">
    {departure && activeFlight && <div ref={outgoing} className="orbital-space-departure">{departure}</div>}
    <div ref={camera} className="orbital-space-camera">{children}</div>
    {activeFlight?.kind === 'jump' && <div ref={streaks} className="orbital-space-streaks"/>}
  </div>;
}
