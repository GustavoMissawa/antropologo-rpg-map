'use client';

import {useLayoutEffect, useRef} from 'react';
import {galacticCamera} from '../lib/galactic-flight';
import {galacticGeometry} from '../lib/galactic-space';
import {pageOrbitalScene} from '../lib/orbital-disk';
import {createGalaxyRenderer} from './galaxy-renderer';

/**
 * The workspace sky uses the SAME three-dimensional gas, dust and star renderer
 * as the Home. OrbitalBackdrop remains underneath as a fallback if graphics fail.
 * Each workspace owns just one graphics surface; the Home flight owns its own.
 */
export function OrbitalWorkspaceGalaxy() {
  const host = useRef<HTMLDivElement>(null);
  const webgl = useRef<HTMLCanvasElement>(null);
  const fallback = useRef<HTMLCanvasElement>(null);

  useLayoutEffect(() => {
    const layer = host.current;
    const stage = layer?.closest<HTMLElement>('.orbital-workspace-universe');
    const glCanvas = webgl.current, canvas = fallback.current;
    if (!layer || !stage || !glCanvas || !canvas) return;

    const root = document.documentElement;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const contrast = matchMedia('(forced-colors: active)');
    let backend: ReturnType<typeof createGalaxyRenderer> | null = null;
    let path: 'webgl2' | 'canvas2d' | null = null;
    let visible = true, frame = 0, redrawFrame = 0, previous = 0, lastPaint = -Infinity;
    const canPaint = () => visible && !document.hidden && !contrast.matches;
    // Canvas still projects the full 3D scene. A steady frame leaves the CPU
    // available for the comet and the editor on devices without WebGL2.
    const canAnimate = () => path === 'webgl2' && canPaint() && !reduced.matches && !stage.hasAttribute('data-in-flight');

    function paint() {
      if (!backend || !path || !canPaint()) return;
      const width = layer!.clientWidth, height = layer!.clientHeight;
      if (width < 1 || height < 1) return;

      // Match the Home's virtual art size rather than inventing a different nebula.
      // The camera is local to this canvas, so it can sit below the fixed header.
      const compact = width <= 900;
      const diameter = compact ? Math.min(Math.max(1, width - 32), 525) : Math.min(width * .78, 870);
      // Keep the galactic core outside the map so it cannot compete with its star.
      const planetary = stage!.hasAttribute('data-planetary');
      const centerX = width * (planetary ? 1.08 : compact ? .50 : .54);
      const centerY = height * (compact ? .45 : .48);
      const bounds = {left: centerX - diameter / 2, top: centerY - diameter / 2,
        width: diameter, height: diameter};
      const {disk, clock} = pageOrbitalScene();
      const camera = galacticCamera(bounds, [0, 0, 0], {x: 0, y: 0}, 0);
      backend.draw({
        camera, scene: galacticGeometry(disk.seed), width, height,
        tier: path === 'canvas2d' ? 2 : width <= 790 ? 1 : 0,
        seconds: clock.seconds, progress: 0, exposure: 1,
        nebulae: root.dataset.nebulae !== 'false',
        light: root.dataset.mode === 'light',
      });
    }

    function tick(now: number) {
      frame = 0;
      if (!backend || !path || !canAnimate()) { previous = 0; return; }
      const compact = layer!.clientWidth <= 790;
      if (previous) {
        const {clock} = pageOrbitalScene();
        clock.seconds += Math.min((now - previous) / 1000, .12) * clock.speed;
      }
      previous = now;
      if (now - lastPaint >= (compact ? 160 : 100)) {
        paint();
        lastPaint = now;
      }
      schedule();
    }

    function schedule() {
      if (!frame && path && backend && canAnimate()) {
        frame = requestAnimationFrame(tick);
      }
    }
    function redraw() {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      lastPaint = -Infinity;
      previous = 0;
      paint();
      schedule();
    }
    function setPath(next: 'webgl2' | 'canvas2d' | null) {
      path = next;
      if (next) stage!.dataset.galaxyRenderer = next;
      else delete stage!.dataset.galaxyRenderer;
      // Context loss/restoration can happen while the regular animation is paused.
      if (next && backend) queueRedraw();
    }
    function queueRedraw() {
      if (!redrawFrame && canPaint()) {
        redrawFrame = requestAnimationFrame(() => {
          redrawFrame = 0;
          redraw();
        });
      }
    }
    function configure() {
      cancelAnimationFrame(redrawFrame);
      redrawFrame = 0;
      backend?.dispose();
      backend = null;
      setPath(null);
      if (contrast.matches || typeof CanvasRenderingContext2D === 'undefined') return;
      backend = createGalaxyRenderer(glCanvas!, canvas!, setPath,
        typeof WebGL2RenderingContext === 'undefined');
      redraw();
    }
    const intersection = typeof IntersectionObserver === 'undefined' ? null
      : new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        if (!visible) {
          cancelAnimationFrame(frame);
          frame = 0;
          previous = 0;
        } else queueRedraw();
      });
    intersection?.observe(layer);
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(queueRedraw);
    resize?.observe(layer);
    const preferences = new MutationObserver(queueRedraw);
    preferences.observe(stage, {attributeFilter: ['data-in-flight', 'data-planetary']});
    preferences.observe(root, {attributes: true,
      attributeFilter: ['data-mode', 'data-nebulae', 'data-orbit-primary', 'data-orbit-secondary']});
    const onVisibility = () => {
      if (document.hidden) {cancelAnimationFrame(frame); frame = 0; previous = 0;}
      else queueRedraw();
    };
    document.addEventListener('visibilitychange', onVisibility);
    reduced.addEventListener('change', redraw);
    contrast.addEventListener('change', configure);
    configure();
    return () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(redrawFrame);
      intersection?.disconnect();
      resize?.disconnect();
      preferences.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      reduced.removeEventListener('change', redraw);
      contrast.removeEventListener('change', configure);
      backend?.dispose();
      delete stage.dataset.galaxyRenderer;
    };
  }, []);

  return <div ref={host} className="orbital-galaxy orbital-workspace-galaxy" aria-hidden="true">
    <canvas ref={webgl} data-galaxy-surface="webgl2"/>
    <canvas ref={fallback} data-galaxy-surface="canvas2d"/>
  </div>;
}
