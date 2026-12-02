import assert from 'node:assert/strict';
import test from 'node:test';
import { cometFrame, cometParticles, cometScreenHead, cometSkyOpacity, maxCometParticles } from '../lib/comet-frame.ts';

test('O cometa mantém enquadramento estável ao adaptar a resolução e compõe o celular separadamente', () => {
  const desktop = cometFrame(1920,640,2,3);
  const lower = cometFrame(1920,640,2,0);
  const mobile = cometFrame(390,500,3,3);
  assert.deepEqual(desktop.head,lower.head);
  assert.deepEqual(desktop.axis,lower.axis);
  assert.equal(desktop.radius,lower.radius);
  assert(lower.scale<desktop.scale);
  assert(desktop.width*desktop.drawHeight*desktop.scale**2 <= 610001);
  assert(mobile.width*mobile.drawHeight*mobile.scale**2 <= 250001);
  assert(mobile.particles<desktop.particles);
  assert.notDeepEqual(mobile.axis,desktop.axis);
  assert(mobile.tail<desktop.tail);
});

test('O raster deixa a cauda ultrapassar o quadro da câmera e mantém o núcleo no mesmo pixel', () => {
  for (const [width,height] of [[375,415],[390,515],[713,455],[1363,582],[1920,710]]) {
    const frame = cometFrame(width,height,2,3);
    const originalHead = cometScreenHead({left:0,top:0,width,height});
    assert(frame.drawHeight > height);
    assert(frame.drawHeight <= height * 1.32 + 1);
    const extendedHeadY = (1 - frame.head[1]) / (frame.drawHeight / height);
    assert(Math.abs(extendedHeadY * frame.drawHeight - originalHead.y) < 1e-9);
    const lowerTrail = (1 - frame.head[1] + frame.axis[1] * frame.tail * .86 + frame.radius * 3) * height;
    assert(lowerTrail > .62 * height, 'a cauda deve continuar além do início da máscara antiga');
    assert(lowerTrail < frame.drawHeight, 'a cauda ainda tem espaço para se dissipar');
  }
  assert.equal(cometSkyOpacity(0),0);
  assert.equal(cometSkyOpacity(.5),1);
  assert(cometSkyOpacity(.84) > 0 && cometSkyOpacity(.84) < .6);
  assert.equal(cometSkyOpacity(1),0);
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
