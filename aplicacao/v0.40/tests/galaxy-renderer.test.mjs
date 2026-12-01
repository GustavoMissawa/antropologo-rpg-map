import assert from 'node:assert/strict';
import test from 'node:test';
import {createGalaxyRenderer} from '../app/galaxy-renderer.ts';
import {diskPoint, galacticCamera, galacticDestination} from '../lib/galactic-flight.ts';
import {galacticGeometry} from '../lib/galactic-space.ts';
import {orbitalConnection} from '../lib/orbital-connection.ts';
import {ORBITAL_DISK_SCALE, orbitalFlowBand} from '../lib/orbital-flow.ts';

test('The live surface releases every GPU resource and recovers from a lost context', () => {
  const created = new Set(), freed = new Set(), paths = [];
  let uploads = 0, instances = 0, attempts = 0, gasPasses = 0, compiled = true;
  const gl = new Proxy({}, {get(_, key) {
    if (key[0] === key[0].toUpperCase()) return 1;
    if (key === 'getShaderParameter' || key === 'getProgramParameter') return () => compiled;
    if (key === 'checkFramebufferStatus') return () => { gasPasses++; return 1; };
    if (key.startsWith('create')) return () => { const value = {}; created.add(value); return value; };
    if (key.startsWith('delete')) return value => { assert(!freed.has(value)); freed.add(value); };
    if (key === 'bufferData') return () => uploads++;
    if (key === 'drawArraysInstanced') return () => instances++;
    return () => {};
  }});
  const webgl = Object.assign(new EventTarget(), {getContext() { attempts++; return gl; }, width: 1, height: 1});
  const canvas = {getContext: () => ({}), width: 1, height: 1};
  const painter = createGalaxyRenderer(webgl, canvas, path => paths.push(path));
  const width = 960, height = 630;
  const bounds = {left: 210, top: 0, width: 600, height: 600};
  const camera = galacticCamera(bounds, galacticDestination('ab10'), {x: 500, y: 375}, 0);
  const view = {camera, scene: galacticGeometry(22), width, height,
    tier: 0, seconds: 0, progress: 0, light: false, nebulae: true, exposure: 1};
  try {
    globalThis.devicePixelRatio = 2;
    painter.draw(view);
    const firstUpload = uploads;
    assert(firstUpload >= 5 && instances >= 5);
    assert(webgl.width <= width * 1.5);
    painter.draw({...view, seconds: 1});
    assert.equal(uploads, firstUpload);
    assert.equal(gasPasses, 1);
    painter.draw({...view, light: true});
    assert.equal(gasPasses, 2);
    painter.draw({...view, nebulae: false});
    assert.equal(gasPasses, 2);
    const event = new Event('webglcontextlost', {cancelable: true});
    webgl.dispatchEvent(event);
    assert(event.defaultPrevented);
    assert.equal(paths.at(-1), 'canvas2d');
    assert.deepEqual(freed, created);
    compiled = false;
    webgl.dispatchEvent(new Event('webglcontextrestored'));
    assert.equal(paths.at(-1), 'canvas2d');
    assert.deepEqual(freed, created);
    compiled = true;
    webgl.dispatchEvent(new Event('webglcontextrestored'));
    assert.equal(paths.at(-1), 'webgl2');
    painter.draw(view);
    assert.equal(uploads, firstUpload * 2);
    assert.equal(gasPasses, 3);
    assert.equal(attempts, 3);
  } finally {
    delete globalThis.devicePixelRatio;
    painter.dispose();
  }
  assert.deepEqual(freed, created);
  assert.deepEqual([webgl.width, webgl.height, canvas.width, canvas.height], [1, 1, 1, 1]);
  webgl.dispatchEvent(new Event('webglcontextrestored'));
  assert.equal(attempts, 3);
});

test('An unsupported WebGL2 context selects a separate Canvas 2D surface', () => {
  const attempts = [];
  const gl = Object.assign(new EventTarget(), {getContext(method) { attempts.push(method); return null; }});
  const canvas = {getContext(method) { attempts.push(method); return {}; }};
  const paths = [];
  const renderer = createGalaxyRenderer(gl, canvas, path => paths.push(path));
  assert.deepEqual(attempts, ['webgl2', '2d']);
  assert.deepEqual(paths, ['canvas2d']);
  renderer.dispose();
});

test('Canvas desenha uma partícula na mesma posição que a origem do fio 3D', t => {
  const points = [];
  const output = {
    setTransform() {}, clearRect() {}, save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, fillRect() {},
    createRadialGradient: () => ({addColorStop() {}}),
    drawImage(_image, x, y, width, height) { points.push([x + width / 2, y + height / 2]); },
  };
  const previous = {document: globalThis.document, devicePixelRatio: globalThis.devicePixelRatio};
  globalThis.devicePixelRatio = 1;
  globalThis.document = {createElement: () => ({getContext: () => ({
    createImageData: (width, height) => ({data: new Uint8ClampedArray(width * height * 4)}),
    putImageData() {},
  })})};
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  });
  const webgl = Object.assign(new EventTarget(), {getContext: () => null});
  const canvas = {width: 1, height: 1, getContext: () => output};
  const renderer = createGalaxyRenderer(webgl, canvas, path => assert.equal(path, 'canvas2d'));
  t.after(() => renderer.dispose());
  const bounds = {left: 30, top: 50, width: 500, height: 500};
  const center = {x: 280, y: 300};
  const target = {x: 560, y: 440};
  const camera = galacticCamera(bounds, [0, 0, 0], center, 0);
  const scene = Object.fromEntries(Object.entries(galacticGeometry(93)).map(([key, value]) =>
    [key, new Float32Array(value.length)]));
  const view = {camera, scene, width: 620, height: 650, tier: 2, progress: 0, light: false, nebulae: false, exposure: 1};
  for (const band of [6, 7]) {
    const anchor = {band, angle: -.46, radius: orbitalFlowBand(band).radius, density: .7};
    const radius = 2 * ORBITAL_DISK_SCALE * anchor.radius;
    scene.disk.set([...diskPoint(radius * Math.cos(anchor.angle), radius * Math.sin(anchor.angle), 0), .003, 0, 1, 0, 1]);
    for (const seconds of [0, .24, 30, 95, 210]) {
      points.length = 0;
      renderer.draw({...view, seconds});
      assert.equal(points.length, 1);
      const {origin} = orbitalConnection(center, target, bounds.width, 1, anchor, seconds, true);
      assert.ok(Math.hypot(points[0][0] - origin.x, points[0][1] - origin.y) < .0001);
    }
  }
});
