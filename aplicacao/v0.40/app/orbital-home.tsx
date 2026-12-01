'use client';

import {useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject} from 'react';
import {ArrowUpRight, CalendarDays, CirclePlus, FileText, Layers3, UserRound} from 'lucide-react';
import {countRules, type Rulebook, type Sheet, type PDF} from '../lib/model';
import {OrbitalArt} from './orbital-art';
import {OrbitalBackdrop} from './orbital-backdrop';
import {OrbitalCharacterRecord} from './orbital-character-record';
import {chooseOrbitalAnchor, orbitalConnection} from '../lib/orbital-connection';
import {pageOrbitalScene, type OrbitalAnchor} from '../lib/orbital-disk';
import type {OrbitalDestination, OrbitalNavigation} from '../lib/orbital-navigation';
import {orbitalEntryRoute, platformHref} from '../lib/platform-navigation';
import type {FirstStepsCue, FirstStepsZone} from '../lib/orbital-first-steps';
import {useOrbitalNavigation} from './use-orbital-navigation';

export type OrbitalHomeProps = {
  books: Rulebook[];
  sheets: Sheet[];
  onSystem: (id: string) => void;
  onAllSystems: () => void;
  onCreateSystem: () => void;
  onCreateCharacter: () => void;
  onOpenCharacter: (sheet: Sheet) => void;
  onAllCharacters: () => void;
  onPdfs: () => void;
  onAgenda: () => void;
  pdfs?: PDF[];
  pdfLoading?: boolean;
  pdfError?: string;
  onAddPdf?: () => void;
};

const DESTINATIONS = [
  {id: 'systems', label: 'Sistemas', icon: Layers3, angle: -0.90, action: 'onAllSystems'},
  {id: 'sheets', label: 'Fichas', icon: UserRound, angle: -0.30, action: 'onAllCharacters'},
  {id: 'pdfs', label: 'PDFs', icon: FileText, angle: 0.31, action: 'onPdfs'},
  {id: 'agenda', label: 'Agenda', icon: CalendarDays, angle: 0.92, action: 'onAgenda'},
] as const;

type Destination = OrbitalDestination;
type Point = {x: number; y: number};
type SceneLayout = {center: Point; width: number; targets: Partial<Record<Destination, Point>>};
type Beam = {id: Destination; activation: number; anchor: OrbitalAnchor};
type NodeInteraction = {
  pointer: Destination | null;
  focus: Destination | null;
  last: Destination | null;
};

function activeNode({pointer, focus, last}: NodeInteraction) {
  if (last && (last === pointer || last === focus)) return last;
  return focus ?? pointer;
}

function orbitPoint(angle: number): Point {
  return {x: 418 + 365 * Math.cos(angle), y: 510 + 425 * Math.sin(angle)};
}

function OrbitalScene({destination, phase, dieActivation, restoringFocus, onSelect, firstStepsCue, onDiskReturn}: {
  destination: Destination | null;
  phase: OrbitalNavigation['phase'];
  dieActivation: number;
  restoringFocus: RefObject<boolean>;
  onSelect: (id: Destination) => void;
  firstStepsCue: FirstStepsCue | null;
  onDiskReturn: () => void;
}) {
  const scene = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<SceneLayout>();
  const geometry = useRef<SceneLayout>(undefined);
  const [beam, setBeam] = useState<Beam | null>(null);
  const [beamVisible, setBeamVisible] = useState(false);
  const diskFrame = useRef<{seconds: number; volume: boolean} | null>(null);
  const track = useRef<SVGPathElement>(null);
  const pulse = useRef<SVGPathElement>(null);
  const marker = useRef<SVGGElement>(null);
  const tether = useRef<{center: Point; width: number; target: Point; beam: Beam} | null>(null);
  const activation = useRef({count: 0, visible: false, fadeUntil: 0});
  const [interaction, setInteraction] = useState<NodeInteraction>({pointer: null, focus: null, last: null});
  const selected = destination;
  const active = selected ?? (phase === 'exploration' ? activeNode(interaction) : null);
  const pointerPreview = active !== null && selected === null && interaction.pointer === active;
  const layoutReady = !!layout;

  useLayoutEffect(() => {
    if (phase === 'returning') setInteraction({pointer: null, focus: null, last: null});
  }, [phase]);

  const drawOrbit = useCallback((seconds: number, volume = false) => {
    diskFrame.current = {seconds, volume};
    const link = tether.current;
    if (!link || !marker.current) return;
    if (!activation.current.visible && performance.now() >= activation.current.fadeUntil) return;
    const {beam, center, target, width} = link;
    const {origin, path, depth} = orbitalConnection(center, target, width, beam.activation, beam.anchor, seconds, volume);
    track.current?.setAttribute('d', path);
    pulse.current?.setAttribute('d', path);
    marker.current.setAttribute('transform', `translate(${origin.x} ${origin.y})`);
    marker.current.setAttribute('opacity', (.77 + .23 * depth).toFixed(3));
  }, []);

  useLayoutEffect(() => {
    const stage = scene.current?.closest('.orbital-stage');
    const drawGalaxyOrbit = (event: Event) => {
      const {detail: seconds} = event as CustomEvent<number>;
      const previous = diskFrame.current;
      if (!previous?.volume || previous.seconds !== seconds) drawOrbit(seconds, true);
    };
    stage?.addEventListener('galaxydiskframe', drawGalaxyOrbit);
    return () => stage?.removeEventListener('galaxydiskframe', drawGalaxyOrbit);
  }, [drawOrbit]);

  function interact(source: 'pointer' | 'focus', id: Destination | null) {
    if (phase !== 'exploration') return;
    setInteraction(previous => {
      const next = {...previous, [source]: id};
      return {...next, last: id ?? activeNode(next) ?? previous.last};
    });
  }

  useLayoutEffect(() => {
    const root = scene.current;
    const art = root?.querySelector('.orbital-art');
    if (!root || !art) return;

    const updateGeometry = () => {
      const rootRect = root.getBoundingClientRect();
      const artRect = art.getBoundingClientRect();
      // A camera transform affects both rects; convert back to scene coordinates.
      const scale = root.offsetWidth ? rootRect.width / root.offsetWidth : 1;
      const center = {
        x: (artRect.left - rootRect.left + artRect.width / 2) / scale,
        y: (artRect.top - rootRect.top + artRect.height / 2) / scale,
      };
      const targets: Partial<Record<Destination, Point>> = {};
      for (const {id} of DESTINATIONS) {
        const anchor = root.querySelector(`[data-orbital-anchor="${id}"]`);
        if (!anchor) continue;
        const target = anchor.getBoundingClientRect();
        targets[id] = {
          x: (target.left - rootRect.left + target.width / 2) / scale,
          y: (target.top - rootRect.top + target.height / 2) / scale,
        };
      }
      const next = {center, width: artRect.width / scale, targets};
      geometry.current = next;
      setLayout(next);
    };
    updateGeometry();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(updateGeometry);
    observer?.observe(root);
    observer?.observe(art);
    window.addEventListener('resize', updateGeometry, {passive: true});
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', updateGeometry);
    };
  }, []);

  useLayoutEffect(() => {
    const state = activation.current;
    if (state.visible) {
      state.visible = false;
      state.fadeUntil = performance.now() + 120;
      setBeamVisible(false);
    }
    if (!active || !layoutReady) return;

    const show = () => {
      const current = geometry.current;
      const target = current?.targets[active];
      if (!current || !target) return;
      const {disk, clock} = pageOrbitalScene();
      const {seconds, volume} = diskFrame.current ?? {seconds: clock.seconds, volume: false};
      const anchor = chooseOrbitalAnchor(disk.anchors, current.center, target, current.width, seconds, Math.random, volume);
      state.visible = true;
      setBeam({id: active, activation: ++state.count, anchor});
      setBeamVisible(true);
    };
    const remaining = state.fadeUntil - performance.now();
    if (remaining <= 0 || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      show();
      return;
    }
    // Finish fading the old star and wire before picking a source for the new destination.
    const timer = setTimeout(show, remaining);
    return () => clearTimeout(timer);
  }, [active, layoutReady]);

  useLayoutEffect(() => {
    const target = beam && layout?.targets[beam.id];
    tether.current = beam && layout && target ? {center: layout.center, width: layout.width, target, beam} : null;
    if (tether.current) {
      const {seconds, volume} = diskFrame.current ?? {seconds: pageOrbitalScene().clock.seconds, volume: false};
      drawOrbit(seconds, volume);
    }
  }, [beam, layout, drawOrbit]);

  const arcStart = orbitPoint(-1.50);
  const arcEnd = orbitPoint(1.52);

  return (
    <div ref={scene} className="orbital-scene" data-observing={active !== null}>
      <OrbitalArt slowDie={active !== null} cruising={pointerPreview || phase === 'destination'} activation={dieActivation}
        cameraMoving={phase !== 'exploration' && phase !== 'destination'}
        onDiskFrame={drawOrbit} boostDisk={firstStepsCue === 'disk'} onDiskReturn={selected ? onDiskReturn : undefined} />
      <svg className="orbital-rail" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id="orbit-rail-light" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" className="orbital-rail-edge" stopOpacity="0" />
            <stop offset=".28" className="orbital-rail-warm" stopOpacity=".68" />
            <stop offset=".71" className="orbital-rail-cool" stopOpacity=".65" />
            <stop offset="1" className="orbital-rail-edge" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d={`M ${arcStart.x} ${arcStart.y} A 365 425 0 0 1 ${arcEnd.x} ${arcEnd.y}`}
          fill="none"
          stroke="url(#orbit-rail-light)"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <svg className="orbital-connection" aria-hidden="true" focusable="false" data-active={beamVisible} data-selecting={(phase === 'entering' || phase === 'switching') && beam?.id === selected && beamVisible} data-destination={beam?.id}>
        <defs>
          <radialGradient id="orbit-source-halo">
            <stop offset="0" className="orbital-source-light" stopOpacity=".85" />
            <stop offset=".24" className="orbital-source-light" stopOpacity=".38" />
            <stop offset="1" className="orbital-source-light" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="orbit-wire-occlusion">
            <stop offset=".72" stopColor="black" />
            <stop offset="1" stopColor="white" />
          </radialGradient>
          {layout && (
            <mask id="orbit-wire-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%">
              <rect width="100%" height="100%" fill="white" />
              <circle cx={layout.center.x} cy={layout.center.y} r={layout.width * .135} fill="url(#orbit-wire-occlusion)" />
            </mask>
          )}
        </defs>
        {beam && (
          <g key={beam.activation} className="orbital-connection-shape">
            <g mask={layout ? 'url(#orbit-wire-mask)' : undefined}>
              <path ref={track} className="orbital-connection-track" pathLength="1" />
              <path ref={pulse} className="orbital-connection-pulse" pathLength="1" />
            </g>
            <g ref={marker} className="orbital-source-star">
              <circle r="12" fill="url(#orbit-source-halo)" className="orbital-source-halo" />
              <g className="orbital-source-flare">
                <circle r="3" />
              </g>
            </g>
          </g>
        )}
      </svg>
      <nav className="orbital-navigation" aria-label="Navegação orbital">
        {DESTINATIONS.map(({id, label, icon: Icon, angle, action}) => {
          const point = orbitPoint(angle);
          return (
            <button
              key={id}
              type="button"
              className="orbital-node"
              data-first-steps={firstStepsCue === 'systems' && id === 'systems' || undefined}
              data-active={active === id}
              data-selected={selected === id}
              aria-label={label}
              aria-expanded={id === 'agenda' ? undefined : selected === id}
              aria-controls={id === 'agenda' ? undefined : 'orbital-destination-panel'}
              aria-hidden={!!selected && selected !== id || undefined}
              tabIndex={selected && selected !== id ? -1 : undefined}
              style={{'--node-x': `${point.x / 10}%`, '--node-y': `${point.y / 10}%`} as CSSProperties}
              onPointerEnter={event => {
                if (event.pointerType !== 'touch') interact('pointer', id);
              }}
              onPointerLeave={() => interact('pointer', null)}
              onPointerCancel={() => interact('pointer', null)}
              onFocus={event => {
                if (!restoringFocus.current && event.currentTarget.matches(':focus-visible')) interact('focus', id);
              }}
              onBlur={() => interact('focus', null)}
              onClick={() => onSelect(id)}
            >
              <span className="orbital-node-dot" data-orbital-anchor={id} aria-hidden="true">
                <span className="orbital-star-ring" />
                <span className="orbital-star-glint" />
              </span>
              <Icon className="orbital-node-icon" size={21} strokeWidth={1.6} aria-hidden="true" />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

export function OrbitalHome(props: OrbitalHomeProps & {
  destination: Destination | null;
  dieActivation: number;
  departing?: boolean;
  onSelectDestination: (destination: Destination | null) => void;
  firstStepsCue: FirstStepsCue | null;
  onFirstStepsZone: (zone: FirstStepsZone | null) => void;
  onDiskReturn: () => void;
}) {
  const {books, sheets, onSystem, onAllSystems, onCreateSystem, onCreateCharacter, onOpenCharacter, onAllCharacters} = props;
  const navigation = useOrbitalNavigation(props.destination);
  const selectDestination = props.onSelectDestination;
  const root = useRef<HTMLDivElement>(null);
  const lastDestination = useRef<Destination | null>(null);
  const restoringFocus = useRef(false);
  const expanded = navigation.destination !== null && navigation.phase !== 'returning';
  const firstStepsZone = navigation.phase === 'exploration' ? 'home'
    : navigation.phase === 'destination' && navigation.destination === 'systems' ? 'systems' : null;
  const reportZone = props.onFirstStepsZone;
  useLayoutEffect(() => {
    reportZone(firstStepsZone);
    return () => reportZone(null);
  }, [firstStepsZone, reportZone]);
  useEffect(() => {
    if (props.departing) return;
    if (navigation.destination) lastDestination.current = navigation.destination;
    if (navigation.phase === 'destination' && !document.querySelector('dialog[open]') && !document.activeElement?.matches('.orbital-d20-control')) root.current?.querySelector<HTMLElement>('#orbital-destination-title')?.focus({preventScroll: true});
    if (navigation.phase === 'exploration' && lastDestination.current) {
      if (!document.querySelector('dialog[open]')) {
        restoringFocus.current = true;
        root.current?.querySelector<HTMLElement>(`[data-orbital-anchor="${lastDestination.current}"]`)?.closest('button')?.focus({preventScroll: true});
        restoringFocus.current = false;
      }
      lastDestination.current = null;
    }
  }, [navigation.phase, navigation.destination, props.departing]);
  useEffect(() => {
    if (!expanded || props.departing) return;
    let press: {id: number; x: number; y: number} | null = null;
    const outside = (target: EventTarget | null) => target instanceof Element && !target.closest(
      '.orbital-destination-panel, .orbital-d20-control, .topbar, dialog, button, a, input, select, textarea, [role="button"], [contenteditable="true"]'
    );
    const down = (event: PointerEvent) => {
      press = event.button === 0 && event.isPrimary !== false && outside(event.target)
        ? {id: event.pointerId, x: event.clientX, y: event.clientY} : null;
    };
    const cancel = () => {press = null;};
    const up = (event: PointerEvent) => {
      const start = press; press = null;
      if (start && start.id === event.pointerId && !event.defaultPrevented && outside(event.target)
        && Math.hypot(event.clientX - start.x, event.clientY - start.y) <= 8
        && !document.querySelector('dialog[open]')) selectDestination(null);
    };
    document.addEventListener('pointerdown', down);
    document.addEventListener('pointerup', up);
    document.addEventListener('pointercancel', cancel);
    return () => {
      document.removeEventListener('pointerdown', down);
      document.removeEventListener('pointerup', up);
      document.removeEventListener('pointercancel', cancel);
    };
  }, [expanded, selectDestination, props.departing]);
  return (
    <div ref={root} className="orbital-home" data-phase={navigation.phase} data-destination={navigation.destination ?? undefined} data-expanded={expanded} data-first-steps={props.firstStepsCue ?? undefined} onKeyDown={event => {
      if (event.key === 'Escape' && navigation.destination && !event.defaultPrevented && !document.querySelector('dialog[open]')) {
        event.preventDefault(); selectDestination(null);
      }
    }}>
      <OrbitalBackdrop />
      <h1 className="orbital-visually-hidden">Início do ANTROPOLOGO RPG</h1>
      <OrbitalScene destination={expanded ? navigation.destination : null} phase={navigation.phase} dieActivation={props.dieActivation}
        restoringFocus={restoringFocus} onSelect={selectDestination} firstStepsCue={props.firstStepsCue}
        onDiskReturn={() => {props.onDiskReturn(); selectDestination(null);}} />
      {navigation.destination && <OrbitalDestinationPanel {...props} destination={navigation.destination} ready={navigation.phase === 'destination'} returning={navigation.phase === 'returning'} onSelect={selectDestination} />}
      <div className="orbital-workspace" inert={navigation.phase !== 'exploration'} aria-hidden={navigation.phase !== 'exploration' || undefined}>
        <section className="orbital-list" aria-labelledby="orbital-systems-heading">
          <h2 id="orbital-systems-heading">Seus sistemas</h2>
          <ul>
            {books.slice(0, 3).map(book => {
              const topics = countRules(book.chapters);
              return (
                <li key={book.id}>
                  <button type="button" className="orbital-shortcut" aria-label={`Entrar no sistema ${book.name}`} onClick={() => onSystem(book.id)}>
                    <Layers3 size={20} strokeWidth={1.5} aria-hidden="true" />
                    <span><strong>{book.name}</strong><small>{topics} {topics === 1 ? 'tópico' : 'tópicos'}</small></span>
                  </button>
                </li>
              );
            })}
            {books.length > 3 && (
              <li><button type="button" className="orbital-shortcut" onClick={onAllSystems}><Layers3 size={20} aria-hidden="true" /><span>Ver todos os sistemas</span></button></li>
            )}
            <li><button type="button" className="orbital-shortcut" onClick={onCreateSystem}><CirclePlus size={20} strokeWidth={1.5} aria-hidden="true" /><span>Criar sistema</span></button></li>
          </ul>
        </section>
        <section className="orbital-list" aria-labelledby="orbital-characters-heading">
          <h2 id="orbital-characters-heading">Seus personagens</h2>
          <ul>
            <li>
              <button type="button" className="orbital-shortcut" aria-label="Ver suas fichas" onClick={onAllCharacters}>
                <UserRound size={20} strokeWidth={1.5} aria-hidden="true" />
                <span>{sheets.length} {sheets.length === 1 ? 'personagem' : 'personagens'}</span>
              </button>
            </li>
            {sheets.slice(0, 2).map(sheet => (
              <li key={sheet.id}>
                <button type="button" className="orbital-shortcut" aria-label={`Abrir ficha de ${sheet.name}`} onClick={() => onOpenCharacter(sheet)}>
                  <UserRound size={20} strokeWidth={1.5} aria-hidden="true" /><span>{sheet.name}</span>
                </button>
              </li>
            ))}
            <li><button type="button" className="orbital-shortcut" onClick={onCreateCharacter}><CirclePlus size={20} strokeWidth={1.5} aria-hidden="true" /><span>Criar personagem</span></button></li>
          </ul>
        </section>
      </div>
    </div>
  );
}


function OrbitalDestinationPanel(props: OrbitalHomeProps & {destination: Destination; ready: boolean; returning: boolean; onSelect: (id: Destination) => void}) {
  const {destination, ready, books, sheets, pdfs = []} = props;
  const current = DESTINATIONS.find(item => item.id === destination)!;
  const Icon = current.icon;
  return <section className="orbital-destination-panel" id="orbital-destination-panel" inert={props.returning} aria-hidden={props.returning || undefined} aria-label={`Destino ${current.label}`}>
    <nav className="orbital-destination-switcher" aria-label="Trocar destino">
      {DESTINATIONS.map(item => <a key={item.id} href={platformHref(orbitalEntryRoute(item.id))} aria-current={item.id === destination ? 'location' : undefined} onClick={event => {
        if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey && event.button === 0) {event.preventDefault(); props.onSelect(item.id);}
      }}>{item.label}</a>)}
    </nav>
    <div className="orbital-destination-content" data-ready={ready} inert={!ready} aria-hidden={!ready || undefined}>
      <h2 tabIndex={-1} id="orbital-destination-title"><Icon size={26} strokeWidth={1.4} aria-hidden="true" />{current.label}</h2>
      {destination === 'systems' && <>
        <p>Escolha o universo da sua próxima história.</p>
        <ul>{books.map(book => <li key={book.id}><button className="orbital-context-item" onClick={() => props.onSystem(book.id)}><Layers3 size={19} aria-hidden="true" /><span><strong>{book.name}</strong><small>{countRules(book.chapters)} tópicos</small></span><ArrowUpRight size={17} aria-hidden="true" /></button></li>)}</ul>
        <button className="orbital-context-action" onClick={props.onCreateSystem}><CirclePlus size={18} aria-hidden="true" />Criar sistema</button>
        <button className="orbital-context-action" onClick={props.onAllSystems}>Ver todos os sistemas<ArrowUpRight size={16} aria-hidden="true" /></button>
      </>}
      {destination === 'sheets' && <>
        <p>{sheets.length ? 'Personagens disponíveis nesta sessão.' : 'Sua próxima história começa com um personagem.'}</p>
        <ul>{sheets.map(sheet => <li key={sheet.id}><OrbitalCharacterRecord sheet={sheet} onOpen={() => props.onOpenCharacter(sheet)}/></li>)}</ul>
        {!sheets.length && <p className="orbital-context-empty">Nenhuma ficha aberta nesta página.</p>}
        <button className="orbital-context-action" onClick={props.onCreateCharacter}><CirclePlus size={18} aria-hidden="true" />Criar personagem</button>
        <button className="orbital-context-action" onClick={props.onAllCharacters}>Ver todas as fichas<ArrowUpRight size={16} aria-hidden="true" /></button>
      </>}
      {destination === 'pdfs' && <>
        <p>Seus manuais, aventuras e referências.</p>
        {props.pdfLoading && !pdfs.length ? <p role="status">Carregando biblioteca…</p> : props.pdfError ? <p role="status">{props.pdfError}</p> : !pdfs.length ? <p className="orbital-context-empty">Nenhum PDF disponível nesta página.</p> : null}
        <ul>{pdfs.map(pdf => <li key={pdf.id}><a className="orbital-context-item" href={pdf.url} target="_blank" rel="noreferrer"><FileText size={19} aria-hidden="true" /><span><strong>{pdf.title}</strong><small>{pdf.category}</small></span><ArrowUpRight size={17} aria-hidden="true" /></a></li>)}</ul>
        {props.onAddPdf && <button className="orbital-context-action" onClick={props.onAddPdf}><CirclePlus size={18} aria-hidden="true" />Adicionar PDF</button>}
        <button className="orbital-context-action" onClick={props.onPdfs}>Abrir biblioteca de PDFs<ArrowUpRight size={16} aria-hidden="true" /></button>
      </>}
      {destination === 'agenda' && <>
        <p>Um lugar para a sua mesa se encontrar.</p>
        <ul className="orbital-agenda-summary"><li><CalendarDays size={19} aria-hidden="true" /><span>Sessões únicas e recorrentes</span></li><li><UserRound size={19} aria-hidden="true" /><span>Sua agenda vinculada à conta de teste</span></li></ul>
        <p className="orbital-context-empty">Consulte as sessões e organize os próximos encontros na Agenda.</p>
        <button className="orbital-context-action" onClick={props.onAgenda}>Abrir Agenda<ArrowUpRight size={16} aria-hidden="true" /></button>
      </>}
    </div>
  </section>;
}
