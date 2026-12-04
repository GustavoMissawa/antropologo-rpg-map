import {strict as assert} from 'node:assert';
import {test} from 'node:test';
import {createNebulaFlow, nebulaDensity, refractGas} from '../app/galaxy-liquid.ts';

const row = (...pixels) => ({width: pixels.length, height: 1, data: Uint8ClampedArray.from(pixels.flat())});

test('A refração neutra preserva o buffer sem alterar nenhum pixel', () => {
  const gas = row([3,10,80,150], [25,50,110,220], [144,144,144,0]);
  const output = row([0,0,0,0], [0,0,0,0], [0,0,0,0]);
  refractGas(gas, output, row([128,128,128,255]), 3, 1);
  assert.deepEqual(output.data, gas.data);
});

test('A direção do campo desloca a nebulosa', () => {
  const gas = row([0,0,0,0], [255,0,0,255], [0,255,0,255]);
  const output = row([0,0,0,0], [0,0,0,0], [0,0,0,0]);
  refractGas(gas, output, row([127,128,128,255]), 3, 1);
  assert.equal(output.data[7] < 35, true);
  assert.equal(output.data[8] > 220, true);
});

const makeImage = (width, height) => ({width, height, data: new Uint8ClampedArray(width * height * 4)});

const cloud = {width: 1, height: 1, alpha: Uint8Array.of(255)};
const empty = {width: 1, height: 1, alpha: Uint8Array.of(0)};
const full = () => 1;

test('O sopro desloca a mesma nebulosa, abre o rastro e termina na distribuição original', () => {
  const flow = createNebulaFlow(490, 350, makeImage);
  const {width, height, data} = flow.image;
  const center = (Math.floor(height / 2) * width + Math.floor(width / 2)) * 4;
  const initial = data.slice();
  assert.equal(flow.push(245, 175, 28, 0, empty, full), false);
  assert.deepEqual(data, initial);

  assert.equal(flow.push(245, 175, 28, 0, cloud, full), true);
  flow.render();
  const first = data.slice();
  assert.ok(first[center] < 128);
  const lateralDisplacement = y => {
    const i = (Math.floor(y * height / 350) * width + Math.floor(width / 2)) * 4;
    return 128 - first[i];
  };
  const core = lateralDisplacement(175);
  const shoulder = lateralDisplacement(195);
  const nearEdge = lateralDisplacement(210);
  assert.ok(shoulder > nearEdge && shoulder <= core * .6);
  assert.ok(nearEdge >= 0 && nearEdge < core * .15);
  assert.equal(lateralDisplacement(225), 0);
  assert.ok(first[center + 2] < 128);
  assert.ok(first.some((value, i) => i % 4 === 2 && value > 128));
  assert.equal(flow.recover(2_520), true);
  flow.render();
  assert.ok(Math.abs((128 - data[center]) - (128 - first[center]) * .5) <= 1);
  assert.equal(flow.recover(29_000), false);
  flow.render();
  assert.deepEqual(data, initial);
});

test('Um gesto novo em outro trecho deixa o retorno da primeira clareira continuar', () => {
  const flow = createNebulaFlow(1000, 500, makeImage);
  const {width, height, data} = flow.image;
  const centerAt = x => 4 * (Math.floor(height / 2) * width + Math.floor(x / 1000 * width));
  flow.push(250, 250, 18, -30, cloud, full);
  flow.render();
  const i = centerAt(250), first = data[i + 1];
  assert.ok(first > 128);
  flow.recover(2300);
  flow.push(760, 250, -10, 20, cloud, full);
  flow.render();
  assert.ok(data[i + 1] > 128 && data[i + 1] < first);
  assert.ok(data[centerAt(760) + 1] < 128);
});

test('A malha é limitada e preserva a região excluída da interação', () => {
  const flow = createNebulaFlow(3840, 2160, makeImage);
  flow.push(1920, 1080, 48, 0, cloud, x => x >= 1920 ? 1 : 0);
  const {width, height, data} = flow.image;
  flow.render();
  assert.ok(width <= 168 && height <= 128);
  const center = 4 * Math.floor(height / 2) * width;
  assert.equal(data[center + 4 * (width / 2 - 1)], 128);
  assert.ok(data[center + 4 * (width / 2)] < 128);
});

test('O contato usa apenas a densidade do gás e respeita a orientação do buffer WebGL', () => {
  const rgba = Uint8Array.of(8, 120, 7, 10, 0, 0, 0, 200);
  assert.deepEqual([...nebulaDensity(rgba, 1, 2).alpha], [10,200]);
  assert.deepEqual([...nebulaDensity(rgba, 1, 2, true).alpha], [200,10]);
});
