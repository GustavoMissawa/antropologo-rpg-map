'use client';

import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { OrbitalDestination } from '../lib/orbital-navigation';
import type { PlatformRoute } from '../lib/platform-navigation';
import { galacticArrival, galacticCamera, galacticDestination, galacticDuration, pdfFlightSeed, projectWorld, ramp,
  type GalacticFlightTarget, type GalaxyBounds } from '../lib/galactic-flight';
import { approachFocus, departureOffset, systemApproachAt, systemApproachDuration, systemDestination,
  type ApproachFrame, type SystemApproach } from '../lib/system-approach';
import { cometPursuitAt, cometScreenHead } from '../lib/comet-frame';
import type { SpacePoint } from '../lib/orbital-system';
import { useGalacticStage } from './use-galactic-stage';
import type {GalaxyView} from './galaxy-renderer';

type Forward = {
  direction: 'forward';
  target: GalacticFlightTarget;
  approach: SystemApproach;
  destination?: OrbitalDestination;
  bounds: GalaxyBounds;
  disk: DOMRect;
  sceneTransform: string;
  reduced: boolean;
};

type SystemReturn = {
  direction: 'return';
  target: 'system';
  approach: SystemApproach;
  snapshot: HTMLElement;
  star: SpacePoint;
  bounds: GalaxyBounds;
  chrome: {node: HTMLElement; bounds: DOMRect}[];
  skyBounds?: GalaxyBounds;
  skyView?: GalaxyView;
  reduced: false;
};

type PdfReturn = {
  direction: 'return';
  target: 'pdfs';
  approach: SystemApproach;
  star: SpacePoint;
  cometBounds: GalaxyBounds;
  contentBounds: GalaxyBounds;
  skyBounds?: GalaxyBounds;
  skyView?: GalaxyView;
  reduced: false;
};

type Departure = Forward | SystemReturn | PdfReturn;
type Visual = HTMLElement | SVGElement;
const beforeApproach = '.orbital-navigation,.orbital-workspace,.orbital-destination-panel,.orbital-rail,.orbital-connection,.orbital-d20,.test-notice';
const afterApproach = '.ruleset-reader-top,.rules-layout > .rule-index,.orbital-system-caption,.ruleset-draft-note';
const motionQuery = '(prefers-reduced-motion: reduce), (forced-colors: active)';
const translate = (x: number, y: number) => `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0)`;

function takeSystemSnapshot(bookId: string): SystemReturn | null {
  const scene = document.querySelector('.orbital-system-scene[data-scene-mode="exploration"]');
  const viewport = scene?.querySelector<HTMLElement>('.orbital-system-viewport');
  const star = viewport?.querySelector<SVGGraphicsElement>('.orbital-map-star')?.getScreenCTM?.();
  if (!scene || !viewport || !star || star.e < 0 || star.e > window.innerWidth || star.f < 0 || star.f > window.innerHeight) return null;
  const skyBounds = workspaceSkyBounds();
  const chrome = [...(scene.closest('.rules-orbital')?.querySelectorAll<HTMLElement>(afterApproach) ?? [])]
    .map(node => ({node: node.cloneNode(true) as HTMLElement, bounds: node.getBoundingClientRect()}));
  return {
    direction: 'return', target: 'system', snapshot: viewport.cloneNode(true) as HTMLElement,
    star: {x: star.e, y: star.f}, bounds: viewport.getBoundingClientRect(), chrome, skyBounds, reduced: false,
    approach: {bookId, active: true, frame: systemApproachAt(1)},
  };
}

function snapshotBounds({left, top, width, height}: DOMRect): GalaxyBounds {
  return {left, top, width, height};
}

function workspaceSkyBounds() {
  const sky = document.querySelector('.orbital-workspace-universe');
  return sky && !sky.hasAttribute('data-in-flight') ? snapshotBounds(sky.getBoundingClientRect()) : undefined;
}

function takePdfSnapshot(): PdfReturn | null {
  const scene = document.querySelector('.comet-environment');
  const content = document.querySelector('.orbital-pdf-content');
  if (!scene || !content || scene.getAttribute('data-comet-flight') === 'true') return null;
  const cometBounds = snapshotBounds(scene.getBoundingClientRect());
  if (!cometBounds.width || !cometBounds.height) return null;
  const star = cometScreenHead(cometBounds);
  const headerBottom = document.querySelector('.topbar')?.getBoundingClientRect().bottom ?? 0;
  if (star.x < 0 || star.x > window.innerWidth || star.y < headerBottom || star.y > window.innerHeight) return null;
  return {
    direction: 'return', target: 'pdfs', star, cometBounds, contentBounds: snapshotBounds(content.getBoundingClientRect()),
    skyBounds: workspaceSkyBounds(), reduced: false,
    approach: {bookId: pdfFlightSeed, active: true, frame: systemApproachAt(1)},
  };
}

export function useSystemApproach(orbital: boolean, orbitalHome: boolean, light: boolean, nebulae: boolean, workspaceBook?: string) {
  const homeLayer = useRef<HTMLDivElement>(null);
  const flightLayer = useRef<HTMLDivElement>(null);
  const galaxyLayer = useRef<HTMLDivElement>(null);
  const skipRef = useRef<HTMLButtonElement>(null);
  const systemApproach = useRef<SystemApproach | null>(null);
  const finishRef = useRef<((handoff?: boolean) => void) | null>(null);
  const [departure, setDeparture] = useState<Departure | null>(null);
  const {draw, path, getWorkspaceView} = useGalacticStage(orbital, orbitalHome, !!departure,
    workspaceBook, galaxyLayer, homeLayer, light, nebulae);

  const trackApproach = useCallback((from: PlatformRoute, to: PlatformRoute, travel: boolean) => {
    finishRef.current?.(false);
    systemApproach.current = null;
    setDeparture(null);
    if (!travel || document.hidden || !document.documentElement.animate) return;
    const reduced = matchMedia(motionQuery).matches;
    if (to.page === 'home' && !to.destination && !reduced) {
      const snapshot = from.page === 'pdfs' ? takePdfSnapshot()
        : from.page === 'rules' && from.bookId !== undefined ? takeSystemSnapshot(from.bookId) : null;
      if (snapshot) setDeparture({...snapshot, skyView: getWorkspaceView(snapshot.approach.bookId)});
      return;
    }
    const source = homeLayer.current;
    const art = source?.querySelector('.orbital-art');
    if (from.page !== 'home' || !source || !art) return;
    const target: GalacticFlightTarget = to.page === 'pdfs' ? 'pdfs' : 'system';
    if (target === 'pdfs' && reduced) return;
    const bookId = to.page === 'pdfs' ? pdfFlightSeed : to.page === 'rules' && to.topicId === undefined ? to.bookId : undefined;
    if (bookId === undefined) return;
    const {left, top, width, height} = source.getBoundingClientRect();
    if (!width || !height) return;
    const disk = art.getBoundingClientRect();
    const approach: SystemApproach = {bookId, active: true, frame: systemApproachAt(0, reduced)};
    if (!reduced) {
      const anchor = galacticDestination(bookId);
      approach.frame = galacticArrival(0, galacticCamera(disk, anchor, {x: 0, y: 0}, 0, target), target);
    }
    if (target === 'system') systemApproach.current = approach;
    setDeparture({direction: 'forward', target, approach, destination: from.destination, bounds: {left, top, width, height},
      disk, sceneTransform: getComputedStyle(art.parentElement!).transform, reduced});
  }, [getWorkspaceView]);

  useLayoutEffect(() => {
    if (orbital || !departure) return;
    systemApproach.current = null;
    setDeparture(null);
  }, [orbital, departure]);

  useLayoutEffect(() => {
    const home = homeLayer.current;
    const layer = flightLayer.current;
    const surfaces = galaxyLayer.current;
    const art = home?.querySelector<HTMLElement>('.orbital-art');
    if (!orbital || !departure || !home || !layer || !surfaces || !art) return;
    const scene = art.parentElement!;
    const returning = departure.direction === 'return';
    const {approach, reduced, target} = departure;
    const pdf = target === 'pdfs';
    const returningMap = returning && departure.target === 'system' ? departure : null;
    const returningPdf = returning && departure.target === 'pdfs' ? departure : null;
    if (!approach.active) return;
    const initialWidth = window.innerWidth, initialHeight = window.innerHeight;
    let width = surfaces.clientWidth || initialWidth, height = surfaces.clientHeight || initialHeight;
    const legacy = reduced || !path.current;
    const duration = legacy && !pdf ? systemApproachDuration(width < 790, reduced) : galacticDuration(target, returning);
    const beacon = layer.querySelector<HTMLElement>('.orbital-flight-beacon');
    const backdrop = layer.querySelector<HTMLElement>('.orbital-flight-sky');
    const workspaceSky = layer.closest('.main-wrap')?.querySelector<HTMLElement>('.orbital-workspace-universe');
    const destination = pdf ? null : layer.parentElement?.querySelector<HTMLElement>('.rules-orbital');
    const pdfContent = pdf ? layer.parentElement?.querySelector<HTMLElement>('.orbital-pdf-content') : null;
    const settled = returning ? departure.skyView : undefined;
    const comet = pdf ? layer.closest('.main-wrap')?.querySelector<HTMLElement>('.comet-environment') : null;
    const cometBounds = returningPdf?.cometBounds ?? comet?.getBoundingClientRect();
    const focusTarget = returning ? home.querySelector<HTMLElement>(pdf
      ? '.orbital-navigation button:has([data-orbital-anchor="pdfs"])' : '.orbital-navigation button')
      : (pdf ? pdfContent : destination)?.querySelector<HTMLElement>(pdf ? '.orbital-workspace-heading h1' : '.orbital-system-caption h2');
    const skip = skipRef.current;
    const motion = matchMedia(motionQuery);
    const previousSceneTransform = scene.style.transform;
    const bounds = returning ? art.getBoundingClientRect() : departure.disk;
    const anchor = galacticDestination(approach.bookId);
    const address = systemDestination(approach.bookId);
    const origin = {x: bounds.left + bounds.width * address.x, y: bounds.top + bounds.height * address.y};
    const center = {x: bounds.left + bounds.width * .5, y: bounds.top + bounds.height * .5};
    const stage = destination?.querySelector('.orbital-system-viewport')?.getBoundingClientRect();
    if (!returning && !reduced && height && stage) {
      const mapCenter = stage.top + stage.height * .55;
      const compact = width < 790;
      if (mapCenter > (compact ? height * .73 : height - 36)) {
        window.scrollBy({top: mapCenter - height * (compact ? .65 : .70), behavior: 'instant'});
      }
    }
    const landing = returning ? departure.star
      : cometBounds?.width && cometBounds.height ? cometScreenHead(cometBounds) : approach.landingPoint?.() ?? origin;
    if (!returning) scene.style.transform = departure.sceneTransform;
    if (returning && legacy) {
      approach.active = false;
      setDeparture(current => current === departure ? null : current);
      return;
    }

    const cameraAt = (progress: number) => galacticCamera(bounds, anchor, landing, progress, target);
    const frameAt = (progress: number) => legacy && !pdf ? systemApproachAt(progress, reduced)
      : galacticArrival(progress, cameraAt(progress), target);
    const pathFrames = Array.from({length: 33}, (_, i) => {
      const offset = i / 32;
      const progress = returning ? 1 - offset : offset;
      return {offset, progress, frame: frameAt(progress)};
    });
    const animations: Animation[] = [];
    function animate(element: Visual | null | undefined, keys?: (frame: ApproachFrame, progress: number) => Keyframe) {
      if (!element?.animate) return;
      const keyframes = keys ? pathFrames.map(({offset, progress, frame}) => ({offset, ...keys(frame, progress)})) : [];
      const animation = element.animate(keyframes, {duration, fill: 'both'});
      animation.pause();
      animation.currentTime = 0;
      animations.push(animation);
      return animation;
    }
    // On the PDF return only the clock plays independently. A slow renderer
    // must not reveal the Home or fade the sky before the matching camera frame.
    const skyOpacity = (frame: ApproachFrame) => ({opacity: frame.departureSky});
    const flightClock = animate(backdrop, returningPdf ? undefined : skyOpacity);
    if (returningPdf) animate(backdrop, skyOpacity);
    if (flightClock) flightClock.onfinish = () => { if (!document.hidden) finish(); };
    if (legacy) animate(surfaces, frame => ({opacity: reduced ? frame.departureUi : frame.departureSky}));
    const incoming = [...(destination?.querySelectorAll<HTMLElement>(afterApproach) ?? [])];
    incoming.forEach(element => animate(element, frame => ({opacity: frame.arrivalUi})));
    animate(pdfContent, frame => ({opacity: frame.arrivalUi}));
    const cometTransformOrigin = cometBounds?.width
      ? `${landing.x - cometBounds.left}px ${landing.y - cometBounds.top}px` : undefined;
    const chasedComet = cometTransformOrigin ? comet : null;
    if (chasedComet && cometTransformOrigin) chasedComet.style.transformOrigin = cometTransformOrigin;
    if (reduced) animate(home, frame => ({opacity: frame.departureUi}));
    else home.querySelectorAll<Visual>(beforeApproach).forEach(element => {
      const opacity = Number(getComputedStyle(element).opacity);
      animate(element, frame => ({opacity: (Number.isFinite(opacity) ? opacity : 1) * frame.departureUi}));
    });
    if (!reduced && legacy) {
      const base = getComputedStyle(art).transform;
      const scale = bounds.width / art.offsetWidth || 1;
      animate(art, frame => {
        const focus = approachFocus(origin, landing, frame.departureSweep);
        const offset = departureOffset(origin, center, focus, frame.departureZoom);
        return {transform: `${translate(offset.x / scale, offset.y / scale)} ${base === 'none' ? '' : base} scale(${frame.departureZoom})`,
          opacity: frame.departureDisk};
      });
    }
    const returnLayer = layer.querySelector<HTMLElement>('.orbital-galaxy-return');
    if (returningMap && returnLayer) {
      Object.assign(returningMap.snapshot.style, {inset: 'auto', left: returningMap.bounds.left + 'px', top: returningMap.bounds.top + 'px',
        width: returningMap.bounds.width + 'px', height: returningMap.bounds.height + 'px'});
      returnLayer.appendChild(returningMap.snapshot);
      for (const {node, bounds: rect} of returningMap.chrome) {
        Object.assign(node.style, {position: 'absolute', inset: 'auto', left: rect.left + 'px', top: rect.top + 'px',
          width: rect.width + 'px', margin: '0', maxHeight: rect.height + 'px', overflow: 'hidden'});
        returnLayer.appendChild(node);
        animate(node, frame => ({opacity: frame.arrivalUi}));
      }
    }
    const returnSvg = returnLayer?.querySelector<SVGElement>('.orbital-world-svg');
    if (returnSvg && returningMap) returnSvg.style.transformOrigin = `${landing.x - returningMap.bounds.left}px ${landing.y - returningMap.bounds.top}px`;
    const returnStar = returnSvg?.querySelector<SVGElement>('.orbital-map-star');
    const returnTracks = returnSvg?.querySelector<SVGElement>('.orbital-solar-tracks');
    const returnBodies = returnSvg?.querySelector<SVGElement>('.orbital-map-bodies');
    const returnLabels = returnSvg?.querySelectorAll<SVGElement>('[data-world-label]');
    const returnSky = returnLayer?.querySelector<HTMLElement>('.orbital-system-sky');
    let id = 0;
    let elapsed = 0;
    let start = 0;
    let lastTime = 0;
    let lastPaint = 0;
    let lastSky = '';
    let slowFrames = 0;
    let lowerQuality = false;

    function paint(progress: number, seconds: number) {
      if (returningPdf) {
        const offset = (1 - progress) * duration;
        animations.forEach(animation => { if (animation !== flightClock) animation.currentTime = offset; });
      }
      const currentLanding = !returning && progress > .73 ? approach.landingPoint?.() ?? landing : landing;
      const camera = legacy ? undefined : draw(bounds, height, width, anchor, currentLanding, progress, approach.bookId, lowerQuality, target, settled);
      const frame = camera ? galacticArrival(progress, camera, target) : frameAt(progress);
      approach.frame = frame;
      const focus = camera ? projectWorld(camera, [0, 0, 0], true)
        : approachFocus(origin, landing, frame.departureSweep);
      approach.focus = reduced ? undefined : focus;
      // The rendered map is already present when the first destination light becomes visible.
      if (!returning && (progress === 0 || frame.arrivalStar > 0)) approach.paintSystem?.(seconds * frame.arrivalZoom);
      const finalSky = ramp(.945, 1, progress).toFixed(4);
      if (finalSky !== lastSky) {
        lastSky = finalSky;
        workspaceSky?.style.setProperty('--workspace-flight-opacity', finalSky);
        destination?.style.setProperty('--galactic-arrival-sky', finalSky);
        returnLayer?.style.setProperty('--galactic-arrival-sky', finalSky);
      }
      const pursuit = pdf ? cometPursuitAt(progress) : null;
      if (chasedComet && pursuit) {
        // Use the same painted camera frame as the light, including when a frame is dropped.
        chasedComet.style.transform = `${translate(focus.x - landing.x, focus.y - landing.y)} scale(${pursuit.cometScale.toFixed(5)})`;
        chasedComet.style.opacity = pursuit.reveal.toFixed(4);
      }
      if (beacon) {
        const glimmer = legacy || pdf ? 0 : ramp(.779, .817, progress) * (1 - ramp(.831, .894, progress));
        const cometGlow = pursuit?.glow ?? 0;
        const scale = pursuit && cometGlow > 0 ? pursuit.glowScale
          : glimmer > 0 ? .33 + .3 * ramp(.795, .878, progress) : 1;
        if (pursuit) {
          beacon.dataset.pursuit = String(cometGlow > 0);
          if (cometGlow > 0) {
            // Retain the wake's orientation at the same point on the path as
            // the camera pulls away. Reversing the camera must not flip the tail.
            const earlier = progress - .016;
            const behind = camera ? projectWorld(cameraAt(earlier), [0, 0, 0], true)
              : approachFocus(origin, landing, ramp(.06, .89, earlier));
            const dx = focus.x - behind.x, dy = focus.y - behind.y;
            if (dx || dy) beacon.style.setProperty('--comet-wake-angle', `${Math.atan2(dy, dx)}rad`);
            beacon.style.setProperty('--comet-wake-length', pursuit.wakeLength.toFixed(3));
          }
        }
        beacon.style.transform = `${translate(focus.x, focus.y)} scale(${scale.toFixed(3)})`;
        const departureBeacon = returningPdf ? 0 : frame.beacon;
        beacon.style.opacity = Math.max(departureBeacon, glimmer * .78, cometGlow * .9).toFixed(3);
      }
      if (returnSvg) returnSvg.style.transform = `${translate(focus.x - landing.x, focus.y - landing.y)} scale(${frame.arrivalZoom})`;
      if (returnStar) returnStar.style.opacity = frame.arrivalStar.toFixed(3);
      if (returnTracks) returnTracks.style.opacity = frame.arrivalTracks.toFixed(3);
      if (returnBodies) returnBodies.style.opacity = frame.arrivalPlanets.toFixed(3);
      returnLabels?.forEach(label => { label.style.opacity = frame.arrivalLabels.toFixed(3); });
      if (returnSky) returnSky.style.opacity = frame.arrivalSky.toFixed(3);
      if (returnLayer) returnLayer.style.visibility = frame.arrivalStar > 0 ? 'visible' : 'hidden';
    }

    function finish(handoff = true) {
      if (!approach.active) return;
      cancelAnimationFrame(id);
      animations.forEach(animation => animation.finish());
      if (handoff) paint(returning ? 0 : 1, 0);
      approach.active = false;
      approach.resumeSystem?.();
      systemApproach.current = null;
      setDeparture(current => current === departure ? null : current);
      if (handoff && focusTarget && (document.activeElement === skip || document.activeElement === document.body)) {
        requestAnimationFrame(() => {
          if (focusTarget.isConnected && !document.querySelector('dialog[open]') && document.activeElement === document.body) {
            if (pdf && !returning) focusTarget.tabIndex = -1;
            focusTarget.focus({preventScroll: true});
          }
        });
      }
    }
    function tick(now: number) {
      id = 0;
      if (document.hidden || !approach.active) return;
      const delta = lastTime ? Math.max(0, now - lastTime) : 0;
      lastTime = now;
      elapsed = Math.max(0, now - start);
      slowFrames = delta > 37 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
      lowerQuality ||= slowFrames >= 5;
      if (elapsed >= duration) { finish(); return; }
      const dt = elapsed - lastPaint;
      if (dt >= (lowerQuality ? 32 : path.current === 'canvas2d' ? 25 : 14)) {
        const p = elapsed / duration;
        paint(returning ? 1 - p : p, Math.min(dt, 68) / 1000);
        lastPaint = elapsed;
      }
      id = requestAnimationFrame(tick);
    }
    function syncVisibility() {
      if (document.hidden) {
        cancelAnimationFrame(id);
        id = lastTime = 0;
        animations.forEach(animation => {
          if (!returningPdf || animation === flightClock) {
            animation.pause();
            animation.currentTime = elapsed;
          }
        });
      } else if (!id && approach.active) {
        start = Number(document.timeline?.currentTime ?? performance.now()) - elapsed;
        animations.forEach(animation => {
          if (!returningPdf || animation === flightClock) {
            animation.play();
            animation.startTime = start;
          }
        });
        id = requestAnimationFrame(tick);
      }
    }
    const syncMotion = () => { if (motion.matches && !reduced) finish(); };
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented && !document.querySelector('dialog[open]')) {
        event.preventDefault();
        finish();
      }
    };
    const resize = () => {
      if (Math.abs(window.innerWidth - initialWidth) > 36 || Math.abs(window.innerHeight - initialHeight) > 100) {
        finish();
        return;
      }
      width = surfaces.clientWidth || window.innerWidth;
      height = surfaces.clientHeight || window.innerHeight;
    };
    const resizeObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize);
    resizeObserver?.observe(surfaces);
    if (!reduced) {
      skip?.focus({preventScroll: true});
      art.dataset.flightPaused = 'true';
    }
    paint(returning ? 1 : 0, 0);
    finishRef.current = finish;
    document.addEventListener('keydown', keyboard);
    document.addEventListener('visibilitychange', syncVisibility);
    motion.addEventListener('change', syncMotion);
    window.addEventListener('resize', resize, {passive: true});
    syncVisibility();
    return () => {
      approach.active = false;
      finishRef.current = null;
      cancelAnimationFrame(id);
      if (flightClock) flightClock.onfinish = null;
      animations.forEach(animation => animation.cancel());
      chasedComet?.style.removeProperty('transform-origin');
      chasedComet?.style.removeProperty('transform');
      chasedComet?.style.removeProperty('opacity');
      document.removeEventListener('keydown', keyboard);
      document.removeEventListener('visibilitychange', syncVisibility);
      motion.removeEventListener('change', syncMotion);
      window.removeEventListener('resize', resize);
      resizeObserver?.disconnect();
      delete art.dataset.flightPaused;
      scene.style.transform = previousSceneTransform;
      workspaceSky?.style.removeProperty('--workspace-flight-opacity');
      destination?.style.removeProperty('--galactic-arrival-sky');
      returnLayer?.replaceChildren();
    };
  }, [orbital, departure, draw, path]);

  const skipApproach = useCallback(() => finishRef.current?.(), []);
  return {homeLayer, flightLayer, galaxyLayer, skipRef, systemApproach, departure: orbital ? departure : null, trackApproach, skipApproach};
}
