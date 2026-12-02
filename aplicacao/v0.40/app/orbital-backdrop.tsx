'use client';

import {useEffect, useRef, useState, type CSSProperties} from 'react';
import {createOrbitalStars} from '../lib/orbital-sky';

import {pageNebulaComposition, workspaceNebulaComposition, type NebulaFormation} from '../lib/nebula-composition';

import {mountOrbitalNebulae} from './orbital-nebula';

const stars = createOrbitalStars();

export function OrbitalBackdrop({workspace = false}: {workspace?: boolean}) {
  const backdrop = useRef<HTMLDivElement>(null);
  const nebulae = useRef<HTMLDivElement>(null);
  const [composition, setComposition] = useState<readonly NebulaFormation[]>();
  useEffect(() => {
    const pageComposition = pageNebulaComposition();
    setComposition(workspace ? workspaceNebulaComposition(pageComposition) : pageComposition);
  }, [workspace]);
  useEffect(() => {
    const sky = nebulae.current;
    if (!composition?.length || !sky) return;
    const stage = sky.closest('.orbital-stage, .orbital-workspace-universe');
    let dispose: (() => void) | undefined;
    const sync = () => {
      if (stage?.hasAttribute('data-galaxy-renderer')) {
        dispose?.();
        dispose = undefined;
      } else {
        dispose ??= mountOrbitalNebulae([...sky.querySelectorAll('canvas')], composition);
      }
    };
    const observer = new MutationObserver(sync);
    if (stage) observer.observe(stage, {attributeFilter: ['data-galaxy-renderer']});
    sync();
    return () => { observer.disconnect(); dispose?.(); };
  }, [composition]);
  useEffect(() => {
    const element = backdrop.current;
    if (!element) return;
    let visible = true;
    const update = () => {element.dataset.motion = visible && !document.hidden ? 'running' : 'paused';};
    const observer = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    });
    observer?.observe(element);
    document.addEventListener('visibilitychange', update);
    update();
    return () => {
      observer?.disconnect();
      document.removeEventListener('visibilitychange', update);
    };
  }, []);

  return <div ref={backdrop} className="orbital-backdrop" data-motion="paused"
    data-nebula-count={composition?.length} aria-hidden="true">
    {!!composition?.length && <div ref={nebulae} className="orbital-nebulae">
      {composition.map(formation => <canvas key={formation.seed} className="cosmic-nebula" data-anchor={formation.anchor}
        data-seed={formation.seed} data-family={formation.family} data-accent={formation.accent ?? undefined}
        style={{
          '--nebula-x': `${formation.x}%`, '--nebula-y': `${formation.y}%`,
          '--nebula-tilt': `${formation.tilt}deg`, '--nebula-scale': formation.scale,
          '--nebula-aspect': formation.aspect, '--nebula-strength': formation.opacity,
        } as CSSProperties} />)}
    </div>}
    <svg className="orbital-starfield" viewBox={workspace ? undefined : "0 0 1440 900"} preserveAspectRatio="xMidYMid slice" focusable="false">
      {stars.map((star, index) => <circle key={index} className="orbital-sky-star"
        cx={workspace ? `${(star.x / 14.4).toFixed(3)}%` : star.x} cy={workspace ? `${(star.y / 9).toFixed(3)}%` : star.y}
        r={workspace ? (star.radius * .95 + .29).toFixed(2) : star.radius}
        opacity={workspace ? Math.min(1, star.opacity * 1.22) : star.opacity}
        data-tint={star.tint} data-twinkle={star.twinkle} style={star.twinkle ? {'--star-period': `${8 + index % 6}s`, '--star-delay': `${-index % 13}s`} as CSSProperties : undefined}/>)}
    </svg>
  </div>;
}
