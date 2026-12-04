import {strict as assert} from 'node:assert';
import {test} from 'node:test';
import {createNebulaFlow, refractGas} from '../app/galaxy-liquid.ts';

const row = (...pixels) => ({width: pixels.length, height: 1, data: Uint8ClampedArray.from(pixels.flat())});

test('A refração neutra preserva o buffer sem alterar nenhum pixel', () => {
  const gas = row([3,10,80,150], [25,50,110,220], [144,144,144,0]);
  const output = row([0,0,0,0], [0,0,0,0], [0,0,0,0]);
  refractGas(gas, output, row([128,128,0,255]), 3, 1);
  assert.deepEqual(output.data, gas.data);
});

test('A direção do campo desloca a nebulosa', () => {
  const gas = row([0,0,0,0], [255,0,0,255], [0,255,0,255]);
  const output = row([0,0,0,0], [0,0,0,0], [0,0,0,0]);
  refractGas(gas, output, row([127,128,0,255]), 3, 1);
  assert.equal(output.data[7] < 35, true);
  assert.equal(output.data[8] > 220, true);
});

const makeImage = (width, height) => ({width, height, data: new Uint8ClampedArray(width * height * 4)});

test('Duas passadas na mesma direção compõem o deslocamento e mantêm o estado no repouso', () => {
  const {image, push} = createNebulaFlow(490, 350, makeImage);
  const {width, height, data} = image;
  const center = (Math.floor(height / 2) * width + Math.floor(width / 2)) * 4;
  const full = () => 1;

  push(245, 175, 18, -32, full);
  const first = data.slice();
  assert.ok(first[center] < 128 && first[center + 1] > 128);
  push(245, 175, 0, 0, full);
  assert.deepEqual(data, first);
  push(245, 175, 18, -32, full);
  assert.ok(data[center] < first[center]);
  assert.ok(data[center + 1] > first[center + 1]);
  assert.equal(data[0], 128);
});

test('A malha tem tamanho limitado e preserva a área excluída da interação', () => {
  const {image, push} = createNebulaFlow(3840, 2160, makeImage);
  push(1920, 1080, 48, 0, (x) => x >= 1920 ? 1 : 0);
  const {width, height, data} = image;
  assert.ok(width <= 168 && height <= 128);
  const center = 4 * Math.floor(height / 2) * width;
  assert.equal(data[center + 4 * (width / 2 - 1)], 128);
  assert.ok(data[center + 4 * (width / 2)] < 128);
});
