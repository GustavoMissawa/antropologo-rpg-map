'use client';

import { useEffect, useRef } from 'react';
import { createCometCanvas } from '../lib/comet-canvas';
import { cometFrame, cometQuality, type CometRenderer } from '../lib/comet-frame';

export function CometEnvironment({light}: {light: boolean}) {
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
    let width = 0, height = 0;
    let backend: CometRenderer | null = null;
    let canvas: HTMLCanvasElement | null = null;
    let visible = typeof IntersectionObserver === 'undefined';
    let loading = false, disposed = false;
    let frameId = 0, last = 0, lastDraw = 0, seconds = 2.8;
    let sampleTime = 0, sampleFrames = 0;
    let quality = cometQuality.length - 1;

    const allowed = () => visible && !document.hidden && width>0 && height>0;
    function stop() {
      if (frameId) cancelAnimationFrame(frameId);
      frameId = last = lastDraw = sampleTime = sampleFrames = 0;
    }
    function fit() {
      if (!backend || !width || !height) return;
      const frame = cometFrame(width,height,window.devicePixelRatio || 1,quality);
      backend.resize(frame);
      layer.dataset.cometQuality = String(quality+1);
    }
    function render() { backend?.draw(seconds,currentLight.current); }
    function animate(now: number) {
      frameId = 0;
      if (!allowed() || motion.matches) return;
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
      frameId = requestAnimationFrame(animate);
    }
    function refresh() {
      layer.dataset.cometMotion = motion.matches ? 'reduced' : allowed() && backend ? 'running' : 'paused';
      if (!allowed() || motion.matches || !backend) stop();
      if (!allowed()) return;
      if (!backend && !loading) void start();
      else if (motion.matches) render();
      else if (backend && !frameId) frameId = requestAnimationFrame(animate);
    }
    function replaceCanvas() {
      canvas = document.createElement('canvas');
      canvas.className = 'comet-environment-canvas';
      layer.replaceChildren(canvas);
      return canvas;
    }
    function fallback() {
      try { backend = createCometCanvas(replaceCanvas()); }
      catch { backend = null; }
      layer.dataset.cometRenderer = backend?.kind ?? 'css';
    }
    function abandonWebGL() {
      canvas?.removeEventListener('webglcontextlost',abandonWebGL);
      stop();
      backend?.destroy();
      fallback();
      fit();
      refresh();
    }
    async function start() {
      loading = true;
      try {
        const {createCometWebGL} = await import('../lib/comet-webgl');
        if (disposed) return;
        const target = replaceCanvas();
        backend = createCometWebGL(target);
        target.addEventListener('webglcontextlost',abandonWebGL,{once:true});
        layer.dataset.cometRenderer = backend.kind;
      } catch {
        if (disposed) return;
        fallback();
      }
      fit();
      refresh();
    }
    function measure() {
      const nextWidth = layer.clientWidth, nextHeight = layer.clientHeight;
      if (width!==nextWidth || height!==nextHeight) {
        width=nextWidth;
        height=nextHeight;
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
      stop();
      visibility?.disconnect();
      resize?.disconnect();
      window.removeEventListener('resize',measure);
      document.removeEventListener('visibilitychange',refresh);
      motion.removeEventListener('change',refresh);
      refreshTone.current = null;
      canvas?.removeEventListener('webglcontextlost',abandonWebGL);
      backend?.destroy();
      layer.replaceChildren();
    };
  },[]);

  return <div className="comet-environment" aria-hidden="true" ref={host}/>;
}
