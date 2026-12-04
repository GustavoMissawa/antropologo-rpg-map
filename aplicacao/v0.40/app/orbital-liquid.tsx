'use client';

import { useEffect, useRef } from 'react';
import { liquidRefractionScale } from './galaxy-liquid';

const scope = '.rules-orbital';
const honeyLifetime = 1350;
type Point = {x: number; y: number};

function smooth(value: number) {
  const t = Math.min(1, Math.max(0, value));
  return t * t * (3 - 2 * t);
}

// Signed distance from a rounded card, negative on the inside.
function cardDistance(x: number, y: number, box: DOMRect) {
  const dx = Math.abs(x - box.left - box.width / 2) - box.width / 2 + 20;
  const dy = Math.abs(y - box.top - box.height / 2) - box.height / 2 + 20;
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(0, Math.max(dx, dy)) - 20;
}

export function OrbitalLiquid({bookId}: {bookId: string}) {
  const marker = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const reader = marker.current?.closest<HTMLElement>(scope);
    const wrap = reader?.closest('.main-wrap');
    const galaxy = wrap?.querySelector<HTMLElement>('.orbital-shared-galaxy');
    if (!reader || !galaxy) return;
    const motion = matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active), (prefers-reduced-transparency: reduce)');
    const limit = matchMedia('(pointer: coarse)') ? 34 : 24;
    let frame = 0, lastFrame = 0;
    let active = false;
    let pointer: Point | undefined;
    let honey: {head: Point; wake: Point; target: Point; pull: Point; strength: number; time: number} | undefined;
    let index: DOMRect | undefined;
    let bounds: DOMRect | undefined;
    let raster: ImageData | undefined;

    function stop() {
      cancelAnimationFrame(frame);
      frame = lastFrame = 0;
      pointer = honey = undefined;
      if (active) {
        galaxy!.dispatchEvent(new CustomEvent('galaxyliquidframe', {detail: null}));
        active = false;
      }
    }

    function invalidate() {
      bounds = index = undefined;
    }

    function tick(now: number) {
      frame = 0;
      if (motion.matches || document.hidden) { stop(); return; }
      if (lastFrame && now - lastFrame < limit) { frame = requestAnimationFrame(tick); return; }
      const elapsed = lastFrame ? Math.min(now - lastFrame, 100) : 16;
      lastFrame = now;
      if (!honey || now - honey.time >= honeyLifetime) { stop(); return; }

      if (!galaxy!.dataset.galaxyRenderer || galaxy!.dataset.galaxyVisible === 'false') { stop(); return; }
      if (!bounds) {
        bounds = galaxy!.getBoundingClientRect();
        index = reader!.querySelector('.rule-index')?.getBoundingClientRect();
        if (!bounds.width || !bounds.height) { stop(); return; }
        const step = Math.max(5, bounds.width / 230, bounds.height / 190);
        raster = new ImageData(Math.ceil(bounds.width / step), Math.ceil(bounds.height / step));
      }

      // Two damped followers stretch the nebula along the stroke. No oscillation.
      const {head, wake, target, time} = honey;
      const follow = 1 - Math.exp(-elapsed / 125);
      const trail = 1 - Math.exp(-elapsed / 270);
      head.x += (target.x - head.x) * follow;
      head.y += (target.y - head.y) * follow;
      wake.x += (head.x - wake.x) * trail;
      wake.y += (head.y - wake.y) * trail;
      honey.strength += (1 - honey.strength) * follow;
      const fade = Math.exp(-(now - time) / 390) * smooth((honeyLifetime - now + time) / 190);
      const strength = fade * honey.strength * 255 / liquidRefractionScale;

      const {width, height, data: pixels} = raster!;
      const radius = Math.max(110, Math.min(178, bounds.width * .17));
      for (let row = 0, i = 0; row < height; row++) {
        const y = bounds.top + (row + .5) * bounds.height / height;
        for (let col = 0; col < width; col++, i += 4) {
          const x = bounds.left + (col + .5) * bounds.width / width;
          const headDistance = Math.hypot(x - head.x, y - head.y);
          const wakeDistance = Math.hypot(x - wake.x, y - wake.y);
          const influence = .74 * smooth(1 - headDistance / radius) + .46 * smooth(1 - wakeDistance / (radius * 1.22));
          let pull = 0;
          if (influence > 0) {
            const edge = smooth(Math.min(x - bounds.left, bounds.right - x, y - bounds.top, bounds.bottom - y) / 27);
            const outsideIndex = index?.width && index.height ? smooth(cardDistance(x, y, index) / 14) : 1;
            pull = influence * strength * edge * outsideIndex;
          }
          pixels[i] = 128 - honey.pull.x * pull;
          pixels[i + 1] = 128 - honey.pull.y * pull;
          pixels[i + 3] = 255;
        }
      }
      galaxy!.dispatchEvent(new CustomEvent('galaxyliquidframe', {detail: raster}));
      active = true;
      frame = requestAnimationFrame(tick);
    }

    function stir(event: PointerEvent) {
      if (motion.matches || document.hidden || !event.isPrimary || (event.target as Element).closest(
        '.rule-index,.rules-index-drawer,dialog,[role="dialog"],.system-sheet-options')) {
        pointer = undefined;
        return;
      }
      const now = performance.now();
      const next = {x: event.clientX, y: event.clientY};
      const delta = pointer ? {x: next.x - pointer.x, y: next.y - pointer.y} : {x: 0, y: 0};
      const distance = Math.hypot(delta.x, delta.y);
      if (distance > .7) {
        const force = Math.min(2.5, 30 / distance);
        const pull = {x: delta.x * force, y: delta.y * force};
        if (!honey) honey = {head: {...pointer!}, wake: {...pointer!}, target: next, pull, strength: .15, time: now};
        else {
          honey.target = next;
          honey.pull.x += (pull.x - honey.pull.x) * .32;
          honey.pull.y += (pull.y - honey.pull.y) * .32;
          honey.time = now;
        }
      }
      pointer = next;
      if (!frame && honey) {
        invalidate();
        frame = requestAnimationFrame(tick);
      }
    }
    const release = () => { pointer = undefined; };
    const layout = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(invalidate);
    layout?.observe(reader);
    reader.addEventListener('pointermove', stir, {passive: true});
    reader.addEventListener('pointerdown', stir, {passive: true});
    reader.addEventListener('pointerleave', release);
    reader.addEventListener('pointercancel', release);
    reader.addEventListener('pointerup', release);
    window.addEventListener('scroll', invalidate, {passive: true});
    window.addEventListener('resize', invalidate, {passive: true});
    document.addEventListener('visibilitychange', stop);
    motion.addEventListener('change', stop);
    return () => {
      stop();
      layout?.disconnect();
      reader.removeEventListener('pointermove', stir);
      reader.removeEventListener('pointerdown', stir);
      reader.removeEventListener('pointerleave', release);
      reader.removeEventListener('pointercancel', release);
      reader.removeEventListener('pointerup', release);
      window.removeEventListener('scroll', invalidate);
      window.removeEventListener('resize', invalidate);
      document.removeEventListener('visibilitychange', stop);
      motion.removeEventListener('change', stop);
    };
  }, [bookId]);

  return <span ref={marker} hidden/>;
}
