'use client';

import { useCallback, useLayoutEffect, useRef, type RefObject } from 'react';
import { alignGalacticArrival, galacticCamera, ramp, type GalacticCamera, type GalacticFlightTarget, type GalaxyBounds, type WorldPoint } from '../lib/galactic-flight';
import { galacticGeometry, galacticRegions } from '../lib/galactic-space';
import { pageOrbitalScene } from '../lib/orbital-disk';
import type { SpacePoint } from '../lib/orbital-system';
import { createGalaxyRenderer, type GalaxyView } from './galaxy-renderer';
import type { GalaxyLiquidFrame, NebulaDensity } from './galaxy-liquid';
import { workspaceGalaxyCamera, workspaceGalaxyLanding } from './orbital-workspace-galaxy';

type DisplayedGalaxy = {view: GalaxyView; role: 'home' | 'flight' | 'workspace'; bookId?: string};

export function useGalacticStage(
  shown: boolean, homeShown: boolean, flying: boolean, workspaceBook: string | undefined,
  surfaces: RefObject<HTMLDivElement | null>, home: RefObject<HTMLDivElement | null>,
  light: boolean, nebulae: boolean,
) {
  const renderer = useRef<ReturnType<typeof createGalaxyRenderer> | null>(null);
  const path = useRef<'webgl2' | 'canvas2d' | null>(null);
  const preferences = useRef({light, nebulae});
  preferences.current = {light, nebulae};

  const displayed = useRef<DisplayedGalaxy | undefined>(undefined);
  const liquid = useRef<GalaxyLiquidFrame | undefined>(undefined);
  const syncMarkers = useCallback(() => {
    const surface = surfaces.current;
    const workspace = surface?.parentElement?.querySelector<HTMLElement>('.orbital-workspace-universe');
    for (const marker of [surface, home.current?.parentElement, workspace]) {
      if (!marker) continue;
      if (path.current) marker.dataset.galaxyRenderer = path.current;
      else delete marker.dataset.galaxyRenderer;
    }
  }, [home,surfaces]);

  const mask = useCallback((destination: number) => {
    const layer = surfaces.current;
    if (!layer) return;
    const workspace = destination > 0 ? layer.parentElement?.querySelector('.orbital-workspace-universe') : undefined;
    const box = workspace?.getBoundingClientRect();
    const height = layer.clientHeight || window.innerHeight;
    const top = box?.height ? Math.max(0, box.top) : 0;
    const fade = box?.height ? Math.max(0, box.top + box.height * .60) : height;
    const end = box?.height ? Math.max(fade + 1, box.bottom) : height + 1;
    layer.style.setProperty('--galaxy-top', Math.round(top * destination) + 'px');
    layer.style.setProperty('--galaxy-fade', Math.round(height + (fade-height) * destination) + 'px');
    layer.style.setProperty('--galaxy-end', Math.round(height + 1 + (end-height-1) * destination) + 'px');
  }, [surfaces]);

  const paint = useCallback((camera: GalacticCamera, width: number, height: number, tier: number, progress: number,
      role: DisplayedGalaxy['role'], bookId?: string, exposure = 1) => {
    if (!renderer.current || !path.current || !width || !height) return;
    const {disk, clock} = pageOrbitalScene();
    const view: GalaxyView = {camera, width, height, tier, seconds: clock.seconds, progress,
      scene: galacticGeometry(disk.seed), regions: bookId === undefined ? undefined : galacticRegions(disk.seed, bookId),
      ...preferences.current, exposure};
    const field = role === 'workspace' && view.nebulae && liquid.current?.bookId === bookId
      ? liquid.current?.field : undefined;
    renderer.current.draw(field ? {...view, liquid: field} : view);
    if (role === 'workspace') surfaces.current?.toggleAttribute('data-liquid-warp', !!field);
    if (path.current) displayed.current = {view, role, bookId};
  }, [surfaces]);

  const draw = useCallback((bounds: GalaxyBounds, height: number, width: number, anchor: WorldPoint,
      landing: SpacePoint, progress: number, bookId?: string, degraded = false, target: GalacticFlightTarget = 'system',
      settled?: GalaxyView) => {
    const camera = galacticCamera(bounds, anchor, landing, progress, target);
    const art = home.current?.querySelector<HTMLElement>('.orbital-art');
    const exposure = art?.dataset.diskBoost === 'true' || art?.dataset.cosmicPhase === 'overload' ? 1.17 : 1;
    const overlapping = target === 'pdfs' && progress > .54;
    const tier = progress === 0 ? (width < 750 || path.current === 'canvas2d' ? 1 : 0)
      : progress === 1 && settled ? settled.tier
      : (progress > 0 && degraded) || (progress >= .965 && path.current === 'canvas2d') ? 2
      : width < 750 || path.current === 'canvas2d' || overlapping ? 1 : 0;
    const background = settled && progress > .82
      ? alignGalacticArrival(camera, galacticCamera(bounds, anchor, landing, 1, target), settled.camera, progress)
      : camera;
    mask(bookId === undefined ? 0 : ramp(.82, 1, progress));
    // At the start of a return the workspace already holds this exact frame.
    // Keep the buffer intact until the camera takes its first step away.
    if (!(progress === 1 && settled && displayed.current?.view === settled)) {
      paint(background, width, height, tier, progress, bookId === undefined ? 'home' : 'flight', bookId,
        progress === 1 ? (settled?.exposure ?? 1) : exposure);
    }
    if (bookId === undefined && path.current) {
      home.current?.parentElement?.dispatchEvent(new window.CustomEvent<number>('galaxydiskframe', {detail: pageOrbitalScene().clock.seconds}));
    }
    return camera;
  }, [home, mask, paint]);

  const getWorkspaceView = useCallback((bookId: string) => {
    const current = displayed.current;
    return path.current && current?.bookId === bookId && current.view.progress === 1 ? current.view : undefined;
  }, []);

  useLayoutEffect(() => {
    const layer = surfaces.current;
    const webgl = layer?.querySelector<HTMLCanvasElement>('[data-galaxy-surface="webgl2"]');
    const canvas = layer?.querySelector<HTMLCanvasElement>('[data-galaxy-surface="canvas2d"]');
    if (!shown || !layer || !webgl || !canvas || typeof window.CanvasRenderingContext2D === 'undefined') return;
    const contrast = matchMedia('(forced-colors: active)');
    function updatePath(next: typeof path.current) {
      path.current = next;
      syncMarkers();
      layer!.dispatchEvent(new window.Event('galaxyrendererchange'));
    }
    function configure() {
      renderer.current?.dispose();
      renderer.current = null;
      if (contrast.matches) updatePath(null);
      else renderer.current = createGalaxyRenderer(webgl!, canvas!, updatePath, typeof WebGL2RenderingContext === 'undefined');
    }
    configure();
    contrast.addEventListener('change', configure);
    return () => {
      contrast.removeEventListener('change', configure);
      renderer.current?.dispose();
      renderer.current = null;
      path.current = null;
      syncMarkers();
      displayed.current = undefined;
    };
  }, [shown, surfaces, syncMarkers]);

  useLayoutEffect(() => { if (shown) syncMarkers(); }, [shown, homeShown, flying, workspaceBook, syncMarkers]);

  useLayoutEffect(() => {
    const layer = surfaces.current;
    const art = home.current?.querySelector<HTMLElement>('.orbital-art');
    if (!shown || !homeShown || flying || !layer || !art) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let visible = true;
    let pending = 0;
    let lastPaint = -Infinity;
    let previousSlow = 0;
    let slow = false;
    let measure = true;

    function track(force = false) {
      measure ||= force;
      if (!pending && visible && !document.hidden) pending = requestAnimationFrame(tick);
    }
    function tick(now: number) {
      pending = 0;
      if (!path.current || document.hidden || !visible) return;
      const delta = now - lastPaint;
      if (measure || delta >= (slow ? 62 : 32)) {
        const started = performance.now();
        const bounds = art!.getBoundingClientRect();
        draw(bounds, layer!.clientHeight, layer!.clientWidth, [0, 0, 0], {x: 0, y: 0}, 0, undefined, slow);
        if (Number.isFinite(lastPaint) && !slow) {
          previousSlow = performance.now() - started > 15 ? previousSlow + 1 : Math.max(0, previousSlow - 1);
          slow = previousSlow >= 5;
        }
        measure = false;
        lastPaint = now;
      }
      if (!reduced.matches) track();
    }
    const redraw = () => track(true);
    const onVisibility = () => {
      if (document.hidden) { cancelAnimationFrame(pending); pending = 0; }
      else redraw();
    };
    const intersection = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      layer.dataset.galaxyVisible = String(visible);
      if (visible) redraw();
      else { cancelAnimationFrame(pending); pending = 0; }
    });
    intersection?.observe(art);
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(redraw);
    resize?.observe(art);
    resize?.observe(layer);
    layer.addEventListener('galaxyrendererchange', redraw);
    window.addEventListener('scroll', redraw, {passive: true});
    window.addEventListener('resize', redraw, {passive: true});
    document.addEventListener('visibilitychange', onVisibility);
    reduced.addEventListener('change', redraw);
    if (path.current) draw(art.getBoundingClientRect(), layer.clientHeight, layer.clientWidth, [0, 0, 0], {x: 0, y: 0}, 0);
    redraw();
    return () => {
      cancelAnimationFrame(pending);
      intersection?.disconnect();
      resize?.disconnect();
      layer.removeEventListener('galaxyrendererchange', redraw);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('scroll', redraw);
      window.removeEventListener('resize', redraw);
      reduced.removeEventListener('change', redraw);
      delete layer.dataset.galaxyVisible;
    };
  }, [shown, homeShown, flying, light, nebulae, surfaces, home, draw]);

  useLayoutEffect(() => {
    const layer = surfaces.current;
    const wrap = layer?.parentElement;
    const sky = wrap?.querySelector<HTMLElement>('.orbital-workspace-universe');
    if (!shown || homeShown || flying || !nebulae || liquid.current?.bookId !== workspaceBook) {
      liquid.current = undefined;
      layer?.removeAttribute('data-liquid-warp');
    }
    if (!shown || homeShown || flying || !layer || !wrap || !sky) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const entry = workspaceBook === undefined && displayed.current?.role === 'home' && !reduced.matches
      ? displayed.current.view : undefined;
    let lens = workspaceBook === undefined ? undefined : getWorkspaceView(workspaceBook);
    let visible = true, frame = 0, started = 0, lastPaint = -Infinity;
    let needsRepaint = false;

    function tick(now: number) {
      frame = 0;
      const width = layer!.clientWidth || window.innerWidth;
      const height = layer!.clientHeight || window.innerHeight;
      if (!path.current || !visible || document.hidden || !width || !height) return;
      if (lens && (Math.abs(lens.width - width) > 36 || Math.abs(lens.height - height) > 100)) lens = undefined;
      const destination = lens?.camera ?? workspaceGalaxyCamera(width,height,workspaceBook,
        workspaceBook ? workspaceGalaxyLanding(wrap!,workspaceBook) : undefined);
      started ||= now;
      const settle = entry && !reduced.matches ? ramp(0, 420, now - started) : 1;
      const camera = entry && settle < 1 ? {...destination,
        focal: entry.camera.focal + (destination.focal - entry.camera.focal) * settle,
        principal: {x: entry.camera.principal.x + (destination.principal.x - entry.camera.principal.x) * settle,
          y: entry.camera.principal.y + (destination.principal.y - entry.camera.principal.y) * settle}} : destination;
      const tier = lens?.tier ?? entry?.tier ?? (path.current === 'canvas2d' ? 2 : width <= 790 ? 1 : 0);
      const progress = workspaceBook === undefined ? 0 : 1;
      mask(settle);
      // Leave the completed flight in the same buffer when entering its workspace.
      // Resizes and graphics recovery can request a new draw of that same lens.
      if (!needsRepaint && lens?.width === width && lens.height === height
          && lens.light === light && lens.nebulae === nebulae) {
        displayed.current = {view: lens, role: 'workspace', bookId: workspaceBook};
      } else {
        paint(camera,width,height,tier,progress,'workspace',workspaceBook);
        if (workspaceBook !== undefined) lens = getWorkspaceView(workspaceBook);
      }
      needsRepaint = false;
      lastPaint = now;
      if (settle < 1 || (path.current === 'webgl2' && !reduced.matches && progress === 0)) {
        frame = requestAnimationFrame(animateWorkspace);
      }
    }
    function animateWorkspace(now: number) {
      frame = 0;
      if (!visible || document.hidden || !path.current) return;
      if (now - lastPaint >= (entry && now - started < 420 ? (path.current === 'canvas2d' ? 52 : 32) : 120)) {
        if (Number.isFinite(lastPaint) && !reduced.matches) {
          const {clock} = pageOrbitalScene();
          clock.seconds += Math.min(now - lastPaint, 140) / 1000 * clock.speed;
        }
        tick(now);
      } else frame = requestAnimationFrame(animateWorkspace);
    }
    const redraw = () => {
      if (!frame && visible && !document.hidden) frame = requestAnimationFrame(tick);
    };
    const paintLiquid = (event: Event) => {
      const detail = (event as CustomEvent<GalaxyLiquidFrame>).detail;
      if (!nebulae || !workspaceBook || detail.bookId !== workspaceBook) return;
      liquid.current = detail.field ? detail : undefined;
      layer!.toggleAttribute('data-liquid-warp', !!detail.field);
      const current = displayed.current;
      if (!current || current.role !== 'workspace' || current.bookId !== workspaceBook ||
          !path.current || !visible || document.hidden) {
        needsRepaint = true;
        return;
      }
      renderer.current?.draw({...current.view, liquid: detail.field ?? undefined});
    };
    const readLiquidSource = (event: Event) => {
      const request = (event as CustomEvent<{bookId: string; source?: NebulaDensity}>).detail;
      if (!nebulae || !workspaceBook || request.bookId !== workspaceBook || !visible ||
          !path.current || displayed.current?.bookId !== workspaceBook) return;
      request.source = renderer.current?.readGas();
    };
    const graphicsChanged = () => { needsRepaint = true; redraw(); };
    const visibilityChanged = () => {
      if (document.hidden) {cancelAnimationFrame(frame); frame = 0;}
      else redraw();
    };
    const intersection = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      layer.dataset.galaxyVisible = String(visible);
      if (visible) redraw();
      else {cancelAnimationFrame(frame); frame = 0;}
    });
    intersection?.observe(sky);
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(redraw);
    resize?.observe(sky);
    resize?.observe(layer);
    layer.addEventListener('galaxyrendererchange', graphicsChanged);
    layer.addEventListener('galaxyliquidframe', paintLiquid);
    layer.addEventListener('galaxyliquidsource', readLiquidSource);
    window.addEventListener('scroll', redraw, {passive:true});
    window.addEventListener('resize', redraw, {passive:true});
    document.addEventListener('visibilitychange', visibilityChanged);
    reduced.addEventListener('change', redraw);
    tick(performance.now());
    return () => {
      cancelAnimationFrame(frame);
      intersection?.disconnect();
      resize?.disconnect();
      layer.removeEventListener('galaxyrendererchange', graphicsChanged);
      layer.removeEventListener('galaxyliquidframe', paintLiquid);
      layer.removeEventListener('galaxyliquidsource', readLiquidSource);
      window.removeEventListener('scroll', redraw);
      window.removeEventListener('resize', redraw);
      document.removeEventListener('visibilitychange', visibilityChanged);
      reduced.removeEventListener('change', redraw);
      delete layer.dataset.galaxyVisible;
    };
  }, [shown, homeShown, flying, workspaceBook, light, nebulae, surfaces, mask, paint, getWorkspaceView]);

  return {draw, path, getWorkspaceView};
}
