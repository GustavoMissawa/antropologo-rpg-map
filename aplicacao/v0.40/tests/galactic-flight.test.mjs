import assert from 'node:assert/strict';
import test from 'node:test';
import { alignGalacticArrival, cameraEye, diskFront, diskRight, galacticArrival, galacticCamera, galacticDestination, galacticDuration, pdfFlightSeed, projectWorld } from '../lib/galactic-flight.ts';
import { cometPursuitAt, cometScreenHead } from '../lib/comet-frame.ts';
import { galacticGasMasks, gasTileSize, gasVariants } from '../lib/galactic-gas.ts';
import { galacticGeometry, galacticRegions, galaxyTiers, particleStride } from '../lib/galactic-space.ts';
import { systemDestination } from '../lib/system-approach.ts';

const desktop = {left: 265, top: 22, width: 855, height: 855};
const mobile = {left: 20, top: 86, width: 350, height: 350};
const landing = {x: 733, y: 410};
const near = (actual, expected, tolerance = .000001) => assert(Math.abs(actual - expected) < tolerance, `${actual} ≈ ${expected}`);

test('The 3D departure projects to the original seeded lower arc at each viewport size', () => {
  const ids = ['ab10', 'sistema-com-luas', 'sistema-importado'];
  const anchors = ids.map(galacticDestination);
  assert.equal(new Set(anchors.map(p => p.join(','))).size, ids.length);
  for (const [i, id] of ids.entries()) {
    const point = anchors[i];
    assert.deepEqual(galacticDestination(id), point);
    const x = diskRight.reduce((total, value, axis) => total + value * point[axis], 0);
    const y = diskFront.reduce((total, value, axis) => total + value * point[axis], 0);
    near(Math.hypot(x, y), Math.hypot(...point));
    for (const bounds of [desktop, mobile]) {
      const address = systemDestination(id);
      const camera = galacticCamera(bounds, point, landing, 0);
      const projection = projectWorld(camera, point);
      near(projection.x, bounds.left + bounds.width * address.x);
      near(projection.y, bounds.top + bounds.height * address.y);
      cameraEye(camera).forEach((axis, index) => near(axis, [0, 0, 4.6][index]));
    }
  }
});

test('Depth causes parallax and local coordinates preserve precision through the fly-in', () => {
  const anchor = galacticDestination('ab10');
  const a = [anchor[0] + .06, anchor[1] + .02, anchor[2] + .35];
  const b = [anchor[0] + .06, anchor[1] + .02, anchor[2] - 2];
  const initial = galacticCamera(desktop, anchor, landing, 0);
  const moved = galacticCamera(desktop, anchor, landing, .31);
  const shift = p => {
    const q = projectWorld(initial, p), r = projectWorld(moved, p);
    const f = projectWorld(initial, anchor), g = projectWorld(moved, anchor);
    return Math.hypot((q.x - f.x) - (r.x - g.x), (q.y - f.y) - (r.y - g.y));
  };
  assert(shift(a) > shift(b) * 2);
  let previous = initial.depth + 1;
  for (let i = 0; i <= 1000; i++) {
    const progress = i / 1000;
    const camera = galacticCamera(desktop, anchor, landing, progress);
    assert(camera.depth <= previous + 1e-12);
    previous = camera.depth;
    const world = projectWorld(camera, anchor);
    const local = projectWorld(camera, [0, 0, 0], true);
    near(local.x, world.x);
    near(local.y, world.y);
    near(local.depth, world.depth);
  }
  near(initial.depth / previous, 42_000);
});

test('The first destination light is small and final scale and focus coincide with the running map', () => {
  const anchor = galacticDestination('ab10');
  const camera = p => galacticCamera(desktop, anchor, landing, p);
  const frame = p => galacticArrival(p, camera(p));
  assert.equal(frame(.76).arrivalStar, 0);
  assert(frame(.81).arrivalStar > 0);
  assert(frame(.81).arrivalZoom < .026);
  assert.equal(frame(.86).arrivalPlanets, 0);
  assert.equal(frame(.9).arrivalTracks, 0);
  assert(frame(.94).arrivalTracks > 0);
  assert(frame(.94).arrivalUi === 0);
  assert.equal(frame(1).arrivalZoom, 1);
  for (const item of ['arrivalStar', 'arrivalPlanets', 'arrivalTracks', 'arrivalSky', 'arrivalLabels', 'arrivalUi']) {
    assert.equal(frame(1)[item], 1);
  }
  assert.equal(frame(1).departureSky, 0);
  const last = projectWorld(camera(1), anchor);
  near(last.x, landing.x);
  near(last.y, landing.y);
  assert((camera(.001).depth - camera(.002).depth) / camera(0).depth < .0001);
  assert((camera(.999).depth - camera(1).depth) / camera(1).depth < .001);
});

test('Galaxy and destination volumes are deterministic independently of viewport and quality tier', () => {
  const a = galacticGeometry(42);
  const b = galacticGeometry(108);
  assert.notDeepEqual(a.stars.subarray(0, 80), b.stars.subarray(0, 80));
  galacticGeometry(16); // Evict the first cached geometry and verify re-generation.
  assert.deepEqual(galacticGeometry(42), a);
  for (const {stars, gas, dust, disk} of galaxyTiers) {
    assert(stars <= a.stars.length / particleStride);
    assert(gas <= a.gas.length / particleStride);
    assert(dust <= a.dust.length / particleStride);
    assert(disk <= a.disk.length / particleStride);
  }
  const ab10 = galacticRegions(42, 'ab10');
  assert.equal(ab10.length, 5);
  assert(ab10.every(({radius}, i) => i === 0 || radius < ab10[i - 1].radius / 5));
  assert.notDeepEqual(ab10, galacticRegions(42, 'metamorfos'));
  galacticRegions(42, 'bestiario');
  galacticRegions(42, 'sistema-importado');
  assert.deepEqual(galacticRegions(42, 'ab10'), ab10);
});

test('Both flights retain their endpoint, with eight seconds for a system and a shorter route to the comet', () => {
  assert.equal(galacticDuration('system', false), 8000);
  assert.equal(galacticDuration('pdfs', false), 4100);
  assert.equal(galacticDuration('pdfs', true), 3400);
  const anchor = galacticDestination(pdfFlightSeed);
  for (const bounds of [desktop, mobile]) {
    const head = cometScreenHead(bounds);
    const first = galacticCamera(bounds, anchor, head, 0, 'pdfs');
    const midway = galacticArrival(.65, galacticCamera(bounds, anchor, head, .65, 'pdfs'), 'pdfs');
    assert(midway.arrivalSky > 0 && midway.departureSky > 0);
    assert.equal(midway.arrivalUi, 0);
    const last = galacticCamera(bounds, anchor, head, 1, 'pdfs');
    const pixel = projectWorld(last, [0, 0, 0], true);
    near(first.depth / last.depth, 220);
    near(pixel.x, head.x);
    near(pixel.y, head.y);
    const arrival = galacticArrival(1, last, 'pdfs');
    assert.equal(arrival.departureSky, 0);
    assert.equal(arrival.arrivalSky, 1);
    assert.equal(arrival.arrivalUi, 1);
  }
});

test('Procedural gas tiles are cached, varied and fade to zero at the soft edges', () => {
  const masks = galacticGasMasks();
  const area = gasTileSize ** 2;
  assert.equal(masks.length, area * gasVariants);
  assert.equal(galacticGasMasks(), masks);
  assert.notDeepEqual(masks.subarray(0, area), masks.subarray(area, area * 2));
  for (let layer = 0; layer < gasVariants; layer++) {
    assert.equal(masks[layer * area], 0);
    assert(masks[layer * area + gasTileSize * (gasTileSize / 2) + gasTileSize / 2] > 0);
  }
});

test('A perseguição usa o foco móvel da câmera e entrega o cometa ao enquadramento da Biblioteca', () => {
  const anchor = galacticDestination(pdfFlightSeed);
  const beginning = cometPursuitAt(0);
  const ending = cometPursuitAt(1);
  assert.equal(beginning.glow, 0);
  assert.equal(beginning.reveal, 0);
  assert.equal(ending.glow, 0);
  assert.equal(ending.reveal, 1);
  assert.equal(ending.cometScale, 1);
  assert.equal(cometPursuitAt(.40).glow, 0);
  assert.equal(cometPursuitAt(.53).glow, 1);
  assert.equal(cometPursuitAt(.66).reveal, 0);
  assert.equal(cometPursuitAt(.87).reveal, 1);
  assert.equal(cometPursuitAt(.91).glow, 0);
  for (const bounds of [desktop, mobile]) {
    const head = cometScreenHead(bounds);
    const camera = progress => galacticCamera(bounds, anchor, head, progress, 'pdfs');
    const focus = progress => projectWorld(camera(progress), [0, 0, 0], true);
    const distance = progress => Math.hypot(focus(progress).x - head.x, focus(progress).y - head.y);
    assert(distance(.53) > distance(.66) && distance(.66) > distance(.82));
    assert(camera(.53).depth > camera(.82).depth);
    near(distance(1), 0);
    let previous = beginning;
    for (let i = 1; i <= 100; i++) {
      const current = cometPursuitAt(i / 100);
      assert(current.cometScale >= previous.cometScale && current.reveal >= previous.reveal);
      assert(Math.abs(current.glow - previous.glow) < .14);
      assert(current.cometScale - previous.cometScale < .04);
      previous = current;
    }
    assert(cometPursuitAt(.76).glow > 0 && cometPursuitAt(.76).reveal > 0);
  }
});

test('System and comet return paths start on the identical settled projection and rejoin the original flight', () => {
  for (const bounds of [desktop, mobile]) {
    for (const [target, book] of [['system', 'ab10'], ['pdfs', pdfFlightSeed]]) {
      const anchor = galacticDestination(book);
      const focus = target === 'pdfs' ? cometScreenHead(bounds) : landing;
      const settled = galacticCamera(bounds, anchor, focus, 1, target);
      const adjustedBounds = {...bounds, left: bounds.left + 12, width: bounds.width + 12};
      const path = p => galacticCamera(adjustedBounds, anchor, {x: focus.x, y: focus.y - 45}, p, target);
      const returning = p => alignGalacticArrival(path(p), path(1), settled, p);
      assert.equal(returning(1), settled);
      assert.deepEqual(returning(.82), path(.82));
      for (const point of [[0, 0, 0], [.01, -.021, -.01], [.03, .04, -2]]) {
        const resting = projectWorld(settled, point, true);
        assert.deepEqual(projectWorld(returning(1), point, true), resting);
        const nearby = projectWorld(returning(.9999), point, true);
        near(nearby.x, resting.x, .01);
        near(nearby.y, resting.y, .01);
      }
    }
  }
});
