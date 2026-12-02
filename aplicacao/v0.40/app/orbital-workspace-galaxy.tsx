import {galacticCamera, galacticDestination, pdfFlightSeed, type GalaxyBounds} from '../lib/galactic-flight';
import {cometScreenHead} from '../lib/comet-frame';
import type {SpacePoint} from '../lib/orbital-system';

export function workspaceGalaxyCamera(width: number, height: number, bookId?: string, landing?: SpacePoint) {
  const compact = width <= 900;
  const diameter = compact ? Math.min(Math.max(1, width - 32), 525) : Math.min(width * .78, 870);
  const center = {x: width * (compact ? .50 : .54), y: height * (compact ? .45 : .48)};
  const bounds = {left: center.x - diameter / 2, top: center.y - diameter / 2, width: diameter, height: diameter};
  return bookId === undefined ? galacticCamera(bounds, [0, 0, 0], center, 0)
    : galacticCamera(bounds, galacticDestination(bookId), landing ?? center, 1, bookId === pdfFlightSeed ? 'pdfs' : 'system');
}

export function workspaceGalaxyLanding(wrap: HTMLElement, bookId: string) {
  if (bookId === pdfFlightSeed) {
    const box: GalaxyBounds | undefined = wrap.querySelector('.comet-environment')?.getBoundingClientRect();
    return box?.width && box.height ? cometScreenHead(box) : undefined;
  }
  const star = wrap.querySelector<SVGGraphicsElement>('.orbital-map-star')?.getScreenCTM?.();
  return star ? {x: star.e, y: star.f} : undefined;
}
