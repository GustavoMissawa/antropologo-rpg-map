'use client';

import { useEffect, useRef } from 'react';
import { createNebulaFlow, type GalaxyLiquidFrame } from './galaxy-liquid';

type Point = {x: number; y: number};
const excluded = '.rule-index,.rules-index-drawer,dialog,[role="dialog"],.system-sheet-options';

function smoothEdge(distance: number, width: number) {
  const t = Math.min(1, Math.max(0, distance / width));
  return t * t * (3 - 2 * t);
}

export function OrbitalLiquid({bookId}: {bookId: string}) {
  const marker = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const reader = marker.current?.closest<HTMLElement>('.rules-orbital');
    const galaxy = reader?.closest('.main-wrap')?.querySelector<HTMLElement>('.orbital-shared-galaxy');
    if (!reader || !galaxy) return;
    const motion = matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active), (prefers-reduced-transparency: reduce)');
    const limit = matchMedia('(pointer: coarse)') ? 34 : 24;
    let frame = 0, lastFrame = 0;
    let field: ReturnType<typeof createNebulaFlow> | undefined;
    let gridWidth = 0, gridHeight = 0;
    let bounds: DOMRect | undefined;
    let index: DOMRect | undefined;
    let pointer: Point | undefined;
    let pending: {start: Point; end: Point} | undefined;
    let wake: Point | undefined;
    let carry = {x: 0, y: 0};

    function send(field: ImageData | null) {
      galaxy!.dispatchEvent(new CustomEvent<GalaxyLiquidFrame>('galaxyliquidframe', {detail: {bookId, field}}));
    }

    function suspend() {
      cancelAnimationFrame(frame);
      frame = lastFrame = 0;
      pointer = pending = wake = undefined;
      carry = {x: 0, y: 0};
    }

    function reset() {
      suspend();
      if (field) send(null);
      field = undefined;
    }

    function invalidate() {
      bounds = undefined;
      pointer = undefined;
      pending = undefined;
    }

    function tick(now: number) {
      frame = 0;
      if (motion.matches || document.hidden || galaxy!.dataset.galaxyVisible === 'false') { suspend(); return; }
      if (lastFrame && now - lastFrame < limit) { frame = requestAnimationFrame(tick); return; }
      const elapsed = lastFrame ? Math.min(now - lastFrame, 70) : 16;
      lastFrame = now;
      const segment = pending;
      pending = undefined;
      if (segment) {
        const dx = segment.end.x - segment.start.x, dy = segment.end.y - segment.start.y;
        const distance = Math.hypot(dx, dy);
        const scale = Math.min(1, 62 / Math.max(1, distance));
        const subdivisions = Math.min(3, Math.max(1, Math.ceil(distance / 38)));
        for (let part = 0; part < subdivisions; part++) {
          const t = (part + .5) / subdivisions;
          field!.push(segment.start.x + dx * t, segment.start.y + dy * t,
            dx * scale * .66 / subdivisions, dy * scale * .66 / subdivisions, attenuation);
        }
        // Carry is the remaining travel, not a spring towards the start shape.
        carry.x = carry.x * .48 + dx * scale * .24;
        carry.y = carry.y * .48 + dy * scale * .24;
        wake = {...segment.end};
      } else if (wake) {
        const decay = Math.exp(-elapsed / 76);
        const dx = carry.x * (1 - decay), dy = carry.y * (1 - decay);
        field!.push(wake.x + dx * .5, wake.y + dy * .5, dx, dy, attenuation);
        wake.x += dx;
        wake.y += dy;
        carry.x *= decay;
        carry.y *= decay;
      }
      if (segment || wake) send(field!.image);
      if (Math.hypot(carry.x, carry.y) > .27) frame = requestAnimationFrame(tick);
      else {
        lastFrame = 0;
        wake = undefined;
        carry = {x: 0, y: 0};
      }
    }

    function attenuation(x: number, y: number) {
      const edge = smoothEdge(Math.min(x, y, gridWidth - x, gridHeight - y), 26);
      if (!edge || !index?.width || !bounds) return edge;
      const px = bounds.left + x * bounds.width / gridWidth;
      const py = bounds.top + y * bounds.height / gridHeight;
      const distance = Math.max(index.left - px, px - index.right, index.top - py, py - index.bottom);
      return edge * smoothEdge(distance, 14);
    }

    function stir(event: PointerEvent) {
      if (motion.matches || document.hidden || !galaxy!.dataset.galaxyRenderer ||
          galaxy!.dataset.galaxyVisible === 'false' || !event.isPrimary ||
          (event.target as Element).closest(excluded)) {
        pointer = undefined;
        return;
      }
      if (!bounds) {
        bounds = galaxy!.getBoundingClientRect();
        index = reader!.querySelector('.rule-index')?.getBoundingClientRect();
        if (!bounds.width || !bounds.height) { bounds = undefined; return; }
        if (!field) {
          gridWidth = bounds.width;
          gridHeight = bounds.height;
        }
      }
      const next = {
        x: (event.clientX - bounds.left) * gridWidth / bounds.width,
        y: (event.clientY - bounds.top) * gridHeight / bounds.height,
      };
      if (pointer && Math.hypot(next.x - pointer.x, next.y - pointer.y) >= .7) {
        field ??= createNebulaFlow(gridWidth, gridHeight);
        pending = {start: pending?.start ?? pointer, end: next};
        if (!frame) frame = requestAnimationFrame(tick);
      }
      pointer = next;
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
    document.addEventListener('visibilitychange', suspend);
    motion.addEventListener('change', reset);
    return () => {
      reset();
      layout?.disconnect();
      reader.removeEventListener('pointermove', stir);
      reader.removeEventListener('pointerdown', stir);
      reader.removeEventListener('pointerleave', release);
      reader.removeEventListener('pointercancel', release);
      reader.removeEventListener('pointerup', release);
      window.removeEventListener('scroll', invalidate);
      window.removeEventListener('resize', invalidate);
      document.removeEventListener('visibilitychange', suspend);
      motion.removeEventListener('change', reset);
    };
  }, [bookId]);

  return <span ref={marker} hidden/>;
}
