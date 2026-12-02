'use client';

import { useEffect, useRef } from 'react';
import { createCometCanvas } from '../lib/comet-canvas';
import { cometFrame, cometQuality, type CometRenderer } from '../lib/comet-frame';
import type { GalaxyBounds } from '../lib/galactic-flight';

export function CometEnvironment({light, flight, origin}: {light: boolean; flight?: boolean; origin?: GalaxyBounds}) {
  const host = useRef<HTMLDivElement>(null);
  const currentLight = useRef(light);
  const refreshTone = useRef<(() => void) | null>(null);

  useEffect(() => {
    currentLight.current = light;
    refreshTone.current?.();
  },[light]);

  useEffect(() => {
    const layer = host.current!;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let width = 0, height = 0, dpr = 1;
    let backend: CometRenderer | null = null;
    let canvas: HTMLCanvasElement | null = null;
    let visible = typeof IntersectionObserver === 'undefined';
    let loading = false, attempted = false, disposed = false;
    let frameId = 0, last = 0, lastDraw = 0, seconds = 2.8;
    let sampleTime = 0, sampleFrames = 0;
    let quality = cometQuality.length - 1;

    const allowed = () => !disposed && visible && !document.hidden && width>0 && height>0;
    function stop() {
      if (frameId) cancelAnimationFrame(frameId);
      frameId = last = lastDraw = sampleTime = sampleFrames = 0;
    }
    function fit() {
      if (!backend || !width || !height) return;
      try {
        const frame = cometFrame(width,height,dpr,quality);
        backend.resize(frame);
        if (canvas) canvas.style.blockSize = frame.drawHeight + 'px';
        layer.dataset.cometQuality = String(quality+1);
      } catch {
        degrade();
      }
    }
    function render() {
      try { backend?.draw(seconds,currentLight.current); }
      catch { degrade(); }
    }
    function schedule() {
      if (backend && allowed() && !motion.matches && !frameId) frameId = requestAnimationFrame(animate);
    }
    function animate(now: number) {
      frameId = 0;
      if (!allowed() || motion.matches || !backend) return;
      if (last) {
        const elapsed = now-last;
        seconds += Math.min(120,elapsed)/1000;
        sampleTime += elapsed;
        if (++sampleFrames === 30) {
          if (sampleTime/sampleFrames > 34 && quality>0) {
            quality--;
            fit();
          }
          sampleTime = sampleFrames = 0;
        }
      }
      last = now;
      if (backend?.kind!=='canvas' || now-lastDraw>=30) {
        lastDraw = now;
        render();
      }
      schedule();
    }
    function refresh() {
      layer.dataset.cometMotion = motion.matches ? 'reduced' : allowed() && backend ? 'running' : 'paused';
      if (!allowed() || motion.matches || !backend) stop();
      if (!allowed()) return;
      if (!attempted && !loading) void start();
      if (motion.matches) render();
      else schedule();
    }
    function replaceCanvas() {
      canvas = document.createElement('canvas');
      canvas.className = 'comet-environment-canvas';
      layer.replaceChildren(canvas);
      return canvas;
    }
    function release() {
      stop();
      canvas?.removeEventListener('webglcontextlost',degrade);
      const previous = backend;
      backend = null;
      canvas = null;
      try { previous?.destroy(); }
      catch { /* The failed graphics driver cannot hold up navigation. */ }
      layer.replaceChildren();
    }
    function useCanvas() {
      try { backend = createCometCanvas(replaceCanvas()); }
      catch { backend = null; }
      if (!backend) release();
      layer.dataset.cometRenderer = backend?.kind ?? 'css';
      fit();
    }
    function degrade() {
      const webgl = backend?.kind==='webgl';
      release();
      if (webgl) useCanvas();
      else layer.dataset.cometRenderer = 'css';
      refresh();
    }
    async function start() {
      loading = true;
      try {
        const {createCometWebGL} = await import('../lib/comet-webgl');
        if (!allowed()) return;
        attempted = true;
        const target = replaceCanvas();
        backend = createCometWebGL(target);
        target.addEventListener('webglcontextlost',degrade,{once:true});
        layer.dataset.cometRenderer = backend.kind;
        fit();
      } catch {
        if (!allowed()) return;
        attempted = true;
        release();
        useCanvas();
      } finally {
        loading = false;
        if (!disposed) refresh();
      }
    }
    function measure() {
      const nextWidth = layer.clientWidth, nextHeight = layer.clientHeight;
      const nextDpr = window.devicePixelRatio || 1;
      if (width!==nextWidth || height!==nextHeight || dpr!==nextDpr) {
        width=nextWidth;
        height=nextHeight;
        dpr=nextDpr;
        fit();
      }
      refresh();
    }

    const visibility = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([entry])=>{
      visible = entry.isIntersecting;
      refresh();
    });
    visibility?.observe(layer);
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    resize?.observe(layer);
    window.addEventListener('resize',measure,{passive:true});
    document.addEventListener('visibilitychange',refresh);
    motion.addEventListener('change',refresh);
    refreshTone.current = refresh;
    measure();

    return () => {
      disposed = true;
      visibility?.disconnect();
      resize?.disconnect();
      window.removeEventListener('resize',measure);
      document.removeEventListener('visibilitychange',refresh);
      motion.removeEventListener('change',refresh);
      refreshTone.current = null;
      release();
    };
  },[]);

  return <div className="comet-environment" aria-hidden="true" ref={host} data-comet-flight={flight||undefined}
    data-comet-return={!!origin||undefined} style={origin}/>;
}
