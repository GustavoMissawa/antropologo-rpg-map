import assert from 'node:assert/strict';
import test from 'node:test';
import {createGalaxyRenderer} from '../app/galaxy-renderer.ts';
import {galacticCamera, galacticDestination} from '../lib/galactic-flight.ts';
import {galacticGeometry} from '../lib/galactic-space.ts';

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
