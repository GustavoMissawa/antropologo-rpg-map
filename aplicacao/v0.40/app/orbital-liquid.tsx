'use client';

import { useEffect, useRef } from 'react';
import { createNebulaFlow, type GalaxyLiquidFrame, type NebulaDensity } from './galaxy-liquid';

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
    let frame = 0, timer = 0, lastFrame = 0;
    let recovering = false;
    let source: NebulaDensity | undefined;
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
      clearTimeout(timer);
      frame = timer = lastFrame = 0;
      pointer = pending = wake = undefined;
      carry = {x: 0, y: 0};
    }

    function reset() {
      suspend();
      if (recovering) send(null);
      field = undefined;
      source = undefined;
      recovering = false;
    }

    function invalidate() {
      bounds = undefined;
      source = undefined;
      pointer = undefined;
      pending = undefined;
    }

    function schedule(delay = 0) {
      if (frame) return;
      clearTimeout(timer);
      timer = 0;
      if (delay) timer = window.setTimeout(() => {
        timer = 0;
        frame = requestAnimationFrame(tick);
      }, delay);
      else frame = requestAnimationFrame(tick);
    }

    function readSource() {
      const request = {bookId, source: undefined as NebulaDensity | undefined};
      galaxy!.dispatchEvent(new CustomEvent('galaxyliquidsource', {detail: request}));
      return request.source;
    }

    function tick(now: number) {
      frame = 0;
      if (motion.matches || document.hidden) { suspend(); return; }
      if (lastFrame && now - lastFrame < limit) { schedule(); return; }
      const elapsed = lastFrame ? now - lastFrame : 16;
      lastFrame = now;
      const segment = pending;
      pending = undefined;
      // Each cell returns on its own clock, including while other parts are being pushed.
      const wasRecovering = recovering;
      recovering = recovering && field!.recover(elapsed);
      let engaged = false;
      if (segment && source) {
        const dx = segment.end.x - segment.start.x, dy = segment.end.y - segment.start.y;
        const distance = Math.hypot(dx, dy);
        const scale = Math.min(1, 62 / Math.max(1, distance));
        const subdivisions = Math.min(5, Math.max(1, Math.ceil(distance / 19)));
        for (let part = 0; part < subdivisions; part++) {
          const t = (part + .5) / subdivisions;
          engaged = field!.push(segment.start.x + dx * t, segment.start.y + dy * t,
            dx * scale * .72 / subdivisions, dy * scale * .72 / subdivisions, source, attenuation) || engaged;
        }
        if (engaged) {
          carry.x = carry.x * .53 + dx * scale * .29;
          carry.y = carry.y * .53 + dy * scale * .29;
          wake = {...segment.end};
          recovering = true;
        }
      }
      if (wake && source && !engaged) {
        const decay = Math.exp(-elapsed / 142);
        const dx = carry.x * (1 - decay), dy = carry.y * (1 - decay);
        recovering = field!.push(wake.x + dx * .5, wake.y + dy * .5, dx, dy, source, attenuation) || recovering;
        wake.x += dx;
        wake.y += dy;
        carry.x *= decay;
        carry.y *= decay;
      }
      if (Math.hypot(carry.x, carry.y) <= .33 || !source) {
        wake = undefined;
        carry = {x: 0, y: 0};
      }
      if (recovering) {
        if (galaxy!.dataset.galaxyVisible !== 'false' && field!.render()) send(field!.image);
        schedule(wake || segment ? 0 : 55);
      } else {
        if (wasRecovering) send(null);
        lastFrame = 0;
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
        source ??= readSource();
        if (source) {
          field ??= createNebulaFlow(gridWidth, gridHeight);
          pending = {start: pending?.start ?? pointer, end: next};
          schedule();
        }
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
    const onVisibility = () => {
      if (document.hidden) suspend();
      else if (recovering) schedule();
    };
    document.addEventListener('visibilitychange', onVisibility);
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
      document.removeEventListener('visibilitychange', onVisibility);
      motion.removeEventListener('change', reset);
    };
  }, [bookId]);

  return <span ref={marker} hidden/>;
}
