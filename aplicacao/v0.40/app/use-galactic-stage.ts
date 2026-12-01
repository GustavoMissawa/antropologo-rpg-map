'use client';

import { useCallback, useLayoutEffect, useRef, type RefObject } from 'react';
import { galacticCamera, type GalacticFlightTarget, type GalaxyBounds, type WorldPoint } from '../lib/galactic-flight';
import { galacticGeometry, galacticRegions } from '../lib/galactic-space';
import { pageOrbitalScene } from '../lib/orbital-disk';
import type { SpacePoint } from '../lib/orbital-system';
import { createGalaxyRenderer } from './galaxy-renderer';

export function useGalacticStage(
  shown: boolean, flying: boolean, surfaces: RefObject<HTMLDivElement | null>, home: RefObject<HTMLDivElement | null>,
  light: boolean, nebulae: boolean,
) {
  const renderer = useRef<ReturnType<typeof createGalaxyRenderer> | null>(null);
  const path = useRef<'webgl2' | 'canvas2d' | null>(null);
  const preferences = useRef({light, nebulae});
  preferences.current = {light, nebulae};

  const draw = useCallback((bounds: GalaxyBounds, height: number, width: number, anchor: WorldPoint,
      landing: SpacePoint, progress: number, bookId?: string, degraded = false, target: GalacticFlightTarget = 'system') => {
    const camera = galacticCamera(bounds, anchor, landing, progress, target);
    const skyVisible = progress < (target === 'pdfs' ? .95 : .999);
    if (renderer.current && path.current && width && height && skyVisible) {
      const {disk, clock} = pageOrbitalScene();
      const art = home.current?.querySelector<HTMLElement>('.orbital-art');
      const exposure = art?.dataset.diskBoost === 'true' || art?.dataset.cosmicPhase === 'overload' ? 1.17 : 1;
      const overlapping = target === 'pdfs' && progress > .54;
      const tier = degraded ? 2 : width < 750 || path.current === 'canvas2d' || overlapping ? 1 : 0;
      renderer.current.draw({camera, width, height, tier, seconds: clock.seconds, progress,
        scene: galacticGeometry(disk.seed), regions: bookId === undefined ? undefined : galacticRegions(disk.seed, bookId),
        ...preferences.current, exposure});
      if (bookId === undefined && path.current) {
        surfaces.current?.parentElement?.dispatchEvent(new CustomEvent<number>('galaxydiskframe', {detail: clock.seconds}));
      }
    }
    return camera;
  }, [home, surfaces]);

  useLayoutEffect(() => {
    const layer = surfaces.current;
    const stage = layer?.parentElement;
    const webgl = layer?.querySelector<HTMLCanvasElement>('[data-galaxy-surface="webgl2"]');
    const canvas = layer?.querySelector<HTMLCanvasElement>('[data-galaxy-surface="canvas2d"]');
    if (!shown || !layer || !stage || !webgl || !canvas || typeof window.CanvasRenderingContext2D === 'undefined') return;
    const contrast = matchMedia('(forced-colors: active)');
    function updatePath(next: typeof path.current) {
      path.current = next;
      if (next) stage!.dataset.galaxyRenderer = next;
      else delete stage!.dataset.galaxyRenderer;
      layer!.dispatchEvent(new Event('galaxyrendererchange'));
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
      delete stage.dataset.galaxyRenderer;
    };
  }, [shown, surfaces]);

  useLayoutEffect(() => {
    const layer = surfaces.current;
    const art = home.current?.querySelector<HTMLElement>('.orbital-art');
    if (!shown || flying || !layer || !art) return;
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
  }, [shown, flying, light, nebulae, surfaces, home, draw]);

  return {draw, path};
}
