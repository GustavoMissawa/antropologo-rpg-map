import assert from 'node:assert/strict';
import test from 'node:test';
import { cometFrame, cometParticles, maxCometParticles } from '../lib/comet-frame.ts';

test('O cometa mantém enquadramento estável ao adaptar a resolução e compõe o celular separadamente', () => {
  const desktop = cometFrame(1920,640,2,3);
  const lower = cometFrame(1920,640,2,0);
  const mobile = cometFrame(390,500,3,3);
  assert.deepEqual(desktop.head,lower.head);
  assert.deepEqual(desktop.axis,lower.axis);
  assert.equal(desktop.radius,lower.radius);
  assert(lower.scale<desktop.scale);
  assert(desktop.width*desktop.height*desktop.scale**2 <= 610001);
  assert(mobile.width*mobile.height*mobile.scale**2 <= 250001);
  assert(mobile.particles<desktop.particles);
  assert.notDeepEqual(mobile.axis,desktop.axis);
  assert(mobile.tail<desktop.tail);
});

test('Cada profundidade e a poeira mantêm suas partículas ao reduzir a densidade', () => {
  const seeds = cometParticles(maxCometParticles);
  const mobile = cometParticles(136);
  assert.deepEqual(seeds,cometParticles(maxCometParticles));
  assert.deepEqual(seeds.slice(0,mobile.length),mobile);
  const counts = [0,0,0,0];
  for(let i=3;i<mobile.length;i+=4) {
    counts[mobile[i]]++;
    assert(mobile[i-3]>=0&&mobile[i-3]<1);
    assert(mobile[i-2]>=0&&mobile[i-2]<1);
    assert(mobile[i-1]>=0&&mobile[i-1]<1);
  }
  assert.deepEqual(counts,[72,32,8,24]);
});
